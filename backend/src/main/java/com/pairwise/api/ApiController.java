package com.pairwise.api;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.annotation.Transactional;

@RestController
@RequestMapping("/api")
public class ApiController {
  private final JdbcTemplate db; private final PasswordEncoder passwords; private final TokenService tokens; private final CollaborationSocket socket; private final CodeExecutionService codeExecution;
  ApiController(JdbcTemplate db, PasswordEncoder passwords, TokenService tokens, CollaborationSocket socket, CodeExecutionService codeExecution) { this.db=db; this.passwords=passwords; this.tokens=tokens; this.socket=socket; this.codeExecution=codeExecution; }
  private UUID uid(Authentication a) { return (UUID)a.getPrincipal(); }
  private Map<String,Object> row(String sql, Object... args) { var rows=db.queryForList(sql,args); return rows.isEmpty()?null:rows.get(0); }
  private List<Map<String,Object>> rows(String sql,Object...args) { return db.queryForList(sql,args); }
  private Map<String,Object> user(UUID id) { return row("select id,email,name,created_at from app_users where id=?",id); }
  private Map<String,Object> authBody(UUID id) { return Map.of("token",tokens.issue(id),"user",user(id)); }
  private String text(Map<String,Object> b,String key) { Object v=b.get(key); return v==null?"":v.toString().trim(); }
  private void member(UUID ws, UUID user) { if(row("select id from workspace_members where workspace_id=? and user_id=?",ws,user)==null) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Workspace not found or access denied"); }
  private void owner(UUID ws,UUID user) { member(ws,user); if(row("select id from workspace_members where workspace_id=? and user_id=? and role='Owner'",ws,user)==null) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Workspace owner role required"); }
  private void editor(UUID ws,UUID user) { member(ws,user); }

  @PostMapping("/auth/signup") @Transactional
  public Map<String,Object> signup(@RequestBody Map<String,Object> body) {
    String email=text(body,"email").toLowerCase(Locale.ROOT), name=text(body,"name"), pass=text(body,"password");
    if(!email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$") || name.isBlank() || pass.length()<6) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Enter a valid email, name, and password of at least 6 characters.");
    if(row("select id from app_users where email=?",email)!=null) throw new ResponseStatusException(HttpStatus.CONFLICT,"An account with this email already exists.");
    UUID id=UUID.randomUUID(); db.update("insert into app_users(id,email,password_hash,name,email_verified) values(?,?,?,?,true)",id,email,passwords.encode(pass),name);
    return authBody(id);
  }
  @PostMapping("/auth/login") public Map<String,Object> login(@RequestBody Map<String,Object> body) {
    String email=text(body,"email").toLowerCase(Locale.ROOT); Map<String,Object> found=row("select id,password_hash from app_users where email=?",email);
    if(found==null || !passwords.matches(text(body,"password"),(String)found.get("password_hash"))) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Email or password is incorrect.");
    return authBody((UUID)found.get("id"));
  }
  @GetMapping("/auth/me") public Map<String,Object> me(Authentication auth) { return user(uid(auth)); }
  @GetMapping("/users/{id}") public Map<String,Object> profileById(Authentication auth,@PathVariable UUID id) {
    UUID me=uid(auth); if(!me.equals(id) && row("select 1 from workspace_members mine join workspace_members theirs on theirs.workspace_id=mine.workspace_id where mine.user_id=? and theirs.user_id=? limit 1",me,id)==null) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Profile not found.");
    return user(id);
  }
  @PatchMapping("/auth/profile") public Map<String,Object> profile(Authentication auth,@RequestBody Map<String,Object> body) {
    String name=text(body,"name"); if(name.isBlank()||name.length()>80) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Name must be between 1 and 80 characters.");
    db.update("update app_users set name=? where id=?",name,uid(auth)); return user(uid(auth));
  }

  @GetMapping("/workspaces") public List<Map<String,Object>> listWorkspaces(Authentication auth) { return rows("select w.id,w.name,w.owner_id,w.created_at,w.updated_at,m.role from workspaces w join workspace_members m on m.workspace_id=w.id where m.user_id=? order by m.joined_at desc limit 100",uid(auth)); }
  @PostMapping("/workspaces") @Transactional public Map<String,Object> createWorkspace(Authentication auth,@RequestBody Map<String,Object> body) {
    UUID id=UUID.randomUUID(), user=uid(auth); String name=text(body,"name"); if(name.isBlank()||name.length()>80) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Workspace name must be between 1 and 80 characters.");
    db.update("insert into workspaces(id,name,owner_id) values(?,?,?)",id,name,user); db.update("insert into workspace_members(workspace_id,user_id,role) values(?,?,'Owner')",id,user);
    String html="<main class=\"welcome\">\n  <span class=\"eyebrow\">A little space to build</span>\n  <h1>Hello, world.</h1>\n  <p>Make something good together.</p>\n  <button>Get started</button>\n</main>";
    String css="body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f5f3ee; color: #252a33; font-family: Inter, sans-serif; }\n.welcome { text-align: center; }\nbutton { padding: 12px 18px; border: 0; border-radius: 8px; background: #4868df; color: white; }";
    String js="document.querySelector('button').addEventListener('click', () => { alert('You are ready to build.'); });";
    db.update("insert into workspace_files(workspace_id,name,language,content,created_by,updated_by) values(?, 'index.html','html',?,?,?),(?, 'style.css','css',?,?,?),(?, 'script.js','javascript',?,?,?)",id,html,user,user,id,css,user,user,id,js,user,user);
    return row("select id,name,owner_id,created_at,updated_at from workspaces where id=?",id);
  }
  @GetMapping("/workspaces/{id}") public Map<String,Object> getWorkspace(Authentication auth,@PathVariable UUID id) { member(id,uid(auth)); return row("select id,name,owner_id,created_at,updated_at from workspaces where id=?",id); }
  @PatchMapping("/workspaces/{id}") public Map<String,Object> updateWorkspace(Authentication auth,@PathVariable UUID id,@RequestBody Map<String,Object> body) { owner(id,uid(auth)); String name=text(body,"name"); if(name.isBlank()||name.length()>80) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Workspace name must be between 1 and 80 characters."); db.update("update workspaces set name=?,updated_at=now() where id=?",name,id); return getWorkspace(auth,id); }
  @DeleteMapping("/workspaces/{id}") public void deleteWorkspace(Authentication auth,@PathVariable UUID id) { owner(id,uid(auth)); db.update("delete from workspaces where id=?",id); }

  @GetMapping("/workspaces/{id}/files") public List<Map<String,Object>> files(Authentication auth,@PathVariable UUID id) { member(id,uid(auth)); return rows("select id,workspace_id,name,language,content,updated_at,updated_by from workspace_files where workspace_id=? order by name limit 200",id); }
  @PostMapping("/workspaces/{id}/files") public Map<String,Object> createFile(Authentication auth,@PathVariable UUID id,@RequestBody Map<String,Object> body) {
    UUID me=uid(auth); editor(id,me); String name=text(body,"name"),language=text(body,"language"),content=Objects.toString(body.get("content"),""); if(name.isBlank()||name.length()>120||language.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"File name and language are required.");
    UUID file=UUID.randomUUID(); db.update("insert into workspace_files(id,workspace_id,name,language,content,created_by,updated_by) values(?,?,?,?,?,?,?)",file,id,name,language,content,me,me); Map<String,Object> result=row("select id,workspace_id,name,language,content,updated_at,updated_by from workspace_files where id=?",file); socket.broadcast(id,Map.of("type","file_changed","file",result)); return result;
  }
  @PatchMapping("/workspaces/{id}/files/{fileId}") public Map<String,Object> updateFile(Authentication auth,@PathVariable UUID id,@PathVariable UUID fileId,@RequestBody Map<String,Object> body) {
    UUID me=uid(auth); editor(id,me); if(row("select id from workspace_files where id=? and workspace_id=?",fileId,id)==null) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"File not found.");
    String name=body.containsKey("name")?text(body,"name"):null, language=body.containsKey("language")?text(body,"language"):null; Object content=body.get("content");
    db.update("update workspace_files set name=coalesce(?,name),language=coalesce(?,language),content=coalesce(?,content),updated_by=?,updated_at=now() where id=?",name,language,content,me,fileId);
    Map<String,Object> result=row("select id,workspace_id,name,language,content,updated_at,updated_by from workspace_files where id=?",fileId); socket.broadcast(id,Map.of("type","file_changed","file",result)); return result;
  }
  @DeleteMapping("/workspaces/{id}/files/{fileId}") public void deleteFile(Authentication auth,@PathVariable UUID id,@PathVariable UUID fileId) { editor(id,uid(auth)); db.update("delete from workspace_files where id=? and workspace_id=?",fileId,id); socket.broadcast(id,Map.of("type","file_deleted","fileId",fileId.toString())); }

  @GetMapping("/workspaces/{id}/members") public List<Map<String,Object>> members(Authentication auth,@PathVariable UUID id) { member(id,uid(auth)); return rows("select m.id,m.workspace_id,m.user_id,m.role,m.joined_at,u.email,u.name from workspace_members m join app_users u on u.id=m.user_id where m.workspace_id=? order by m.joined_at",id); }
  @PatchMapping("/workspaces/{id}/members/{memberId}") public void role(Authentication auth,@PathVariable UUID id,@PathVariable UUID memberId,@RequestBody Map<String,Object> body) { owner(id,uid(auth)); String role=text(body,"role"); if(!Set.of("Owner","Editor").contains(role)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid role."); db.update("update workspace_members set role=? where id=? and workspace_id=?",role,memberId,id); }
  @DeleteMapping("/workspaces/{id}/members/{memberId}") public void removeMember(Authentication auth,@PathVariable UUID id,@PathVariable UUID memberId) { owner(id,uid(auth)); db.update("delete from workspace_members where id=? and workspace_id=? and role<>'Owner'",memberId,id); }
  @GetMapping("/workspaces/{id}/invitations") public List<Map<String,Object>> invitations(Authentication auth,@PathVariable UUID id) { member(id,uid(auth)); if(row("select id from workspace_members where workspace_id=? and user_id=? and role='Owner'",id,uid(auth))==null)return List.of(); return rows("select id,email,role,token,status,created_at,expires_at from workspace_invitations where workspace_id=? order by created_at desc limit 50",id); }
  @PostMapping("/workspaces/{id}/invitations") public Map<String,Object> invite(Authentication auth,@PathVariable UUID id,@RequestBody Map<String,Object> body) { UUID me=uid(auth); owner(id,me); String email=text(body,"email").toLowerCase(Locale.ROOT), role=text(body,"role"); if(!email.contains("@")||!Set.of("Owner","Editor").contains(role)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Enter a valid email and role."); String token=UUID.randomUUID().toString(); db.update("insert into workspace_invitations(workspace_id,email,role,invited_by,token,expires_at) values(?,?,?,?,?,?)",id,email,role,me,token,OffsetDateTime.now(ZoneOffset.UTC).plusDays(7)); return row("select id,email,role,token,status,created_at,expires_at from workspace_invitations where token=?",token); }
  @DeleteMapping("/workspaces/{id}/invitations/{inviteId}") public void revoke(Authentication auth,@PathVariable UUID id,@PathVariable UUID inviteId) { owner(id,uid(auth)); db.update("update workspace_invitations set status='revoked' where id=? and workspace_id=? and status='pending'",inviteId,id); }
  @PostMapping("/invitations/{token}/accept") @Transactional public Map<String,Object> accept(Authentication auth,@PathVariable String token) {
    UUID me=uid(auth); Map<String,Object> invite=row("select * from workspace_invitations where token=? and status='pending' and expires_at>now() for update",token);
    if(invite==null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"This invitation is invalid, expired, or already used.");
    String email=(String)user(me).get("email"); if(!email.equalsIgnoreCase((String)invite.get("email"))) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Sign in with the email address this invitation was sent to.");
    UUID ws=(UUID)invite.get("workspace_id"); db.update("insert into workspace_members(workspace_id,user_id,role) values(?,?,?) on conflict(workspace_id,user_id) do update set role=excluded.role",ws,me,invite.get("role")); db.update("update workspace_invitations set status='accepted',accepted_by=? where id=?",me,invite.get("id")); return Map.of("workspaceId",ws);
  }
  @GetMapping("/workspaces/{id}/chat") public List<Map<String,Object>> chat(Authentication auth,@PathVariable UUID id) { member(id,uid(auth)); return rows("select c.id,c.workspace_id,c.sender_id,c.body,c.created_at,u.name as author_name from (select * from workspace_chat_messages where workspace_id=? order by created_at desc limit 100) c join app_users u on u.id=c.sender_id order by c.created_at",id); }
  @PostMapping("/workspaces/{id}/chat") public Map<String,Object> sendChat(Authentication auth,@PathVariable UUID id,@RequestBody Map<String,Object> body) { UUID me=uid(auth); member(id,me); String text=text(body,"body"); if(text.isBlank()||text.length()>2000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Message must be 1 to 2000 characters."); UUID msg=UUID.randomUUID(); db.update("insert into workspace_chat_messages(id,workspace_id,sender_id,body) values(?,?,?,?)",msg,id,me,text); Map<String,Object> result=row("select c.id,c.workspace_id,c.sender_id,c.body,c.created_at,u.name as author_name from workspace_chat_messages c join app_users u on u.id=c.sender_id where c.id=?",msg); socket.broadcast(id,Map.of("type","chat_message","message",result)); return result; }
  @PostMapping("/workspaces/{id}/run") public Map<String,Object> run(Authentication auth,@PathVariable UUID id,@RequestBody Map<String,Object> body) { member(id,uid(auth)); return codeExecution.run(text(body,"language"), body.get("code")==null?"":body.get("code").toString(), text(body,"stdin")); }
}
