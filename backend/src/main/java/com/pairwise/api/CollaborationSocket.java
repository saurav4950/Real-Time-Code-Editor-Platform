package com.pairwise.api;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArraySet;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import tools.jackson.databind.ObjectMapper;

@Component
public class CollaborationSocket extends TextWebSocketHandler {
  private final ObjectMapper json = new ObjectMapper();
  private final Map<UUID, CopyOnWriteArraySet<WebSocketSession>> channels = new ConcurrentHashMap<>();
  @Override public void afterConnectionEstablished(WebSocketSession session) throws Exception {
    UUID ws=(UUID)session.getAttributes().get("workspaceId"), user=(UUID)session.getAttributes().get("userId");
    var set=channels.computeIfAbsent(ws,k->new CopyOnWriteArraySet<>());
    var existing=set.stream().map(s -> ((UUID)s.getAttributes().get("userId")).toString()).distinct().toList();
    set.add(session);
    session.sendMessage(new TextMessage(json.writeValueAsString(Map.of("type","presence:snapshot","members",existing,"meta",Map.of("channel","workspace:"+ws)))));
    broadcast(ws,Map.of("type","presence:join","member",Map.of("presenceId",user.toString()),"meta",Map.of("channel","workspace:"+ws)));
  }
  @Override protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
    UUID ws=(UUID)session.getAttributes().get("workspaceId"), user=(UUID)session.getAttributes().get("userId");
    Map<String,Object> event=json.readValue(message.getPayload(),Map.class); String type=String.valueOf(event.get("type"));
    if(!type.equals("cursor")&&!type.equals("file_draft_changed")) return;
    event.put("workspaceId",ws.toString()); event.put("senderId",user.toString()); event.put("meta",Map.of("channel","workspace:"+ws,"senderId",user.toString())); broadcast(ws,event);
  }
  @Override public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
    UUID ws=(UUID)session.getAttributes().get("workspaceId"), user=(UUID)session.getAttributes().get("userId");
    var set=channels.get(ws); if(set!=null){set.remove(session);if(set.isEmpty())channels.remove(ws,set);}
    broadcast(ws,Map.of("type","presence:leave","member",Map.of("presenceId",user.toString()),"meta",Map.of("channel","workspace:"+ws)));
  }
  public void broadcast(UUID ws,Map<String,Object> event) {
    var set=channels.get(ws); if(set==null)return;
    try { String data=json.writeValueAsString(event); for(var session:set) if(session.isOpen()) try { session.sendMessage(new TextMessage(data)); } catch(Exception ignored) {} }
    catch(Exception ignored) {}
  }
}
