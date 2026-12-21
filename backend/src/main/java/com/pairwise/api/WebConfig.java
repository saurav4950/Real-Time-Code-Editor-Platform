package com.pairwise.api;

import java.util.Map;
import java.util.UUID;
import java.util.List;
import java.util.ArrayList;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.server.HandshakeInterceptor;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;

@Configuration
@EnableWebSocket
public class WebConfig implements WebMvcConfigurer, WebSocketConfigurer {
  private final CollaborationSocket socket;
  private final TokenService tokens;
  private final JdbcTemplate db;
  private final String frontendUrl;
  WebConfig(CollaborationSocket socket, TokenService tokens, JdbcTemplate db, @Value("${app.frontend-url}") String frontendUrl) { this.socket = socket; this.tokens = tokens; this.db = db; this.frontendUrl=frontendUrl; }
  private List<String> origins() {
    var allowed = new ArrayList<>(List.of(frontendUrl, "http://localhost:5173", "http://127.0.0.1:5173", "http://10.*.*.*:5173", "http://192.168.*.*:5173"));
    for (int subnet=16; subnet<=31; subnet++) allowed.add("http://172."+subnet+".*.*:5173");
    return allowed;
  }
  @Override public void addCorsMappings(CorsRegistry registry) { registry.addMapping("/api/**").allowedOriginPatterns(origins().toArray(String[]::new)).allowedMethods("GET","POST","PUT","PATCH","DELETE","OPTIONS").allowedHeaders("*"); }
  @Override public void registerWebSocketHandlers(org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry registry) {
    registry.addHandler(socket, "/ws").addInterceptors(new HandshakeInterceptor() {
      @Override public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler, Map<String,Object> attrs) {
        try {
          var query = request.getURI().getQuery();
          var params = java.util.Arrays.stream((query == null ? "" : query).split("&")).map(s -> s.split("=",2)).filter(p -> p.length == 2).collect(java.util.stream.Collectors.toMap(p -> p[0], p -> java.net.URLDecoder.decode(p[1], java.nio.charset.StandardCharsets.UTF_8), (a,b)->a));
          UUID userId = tokens.userId(params.get("token")); UUID workspaceId = UUID.fromString(params.get("workspaceId"));
          Integer count = db.queryForObject("select count(*) from workspace_members where workspace_id=? and user_id=?", Integer.class, workspaceId, userId);
          if (count == null || count == 0) return false;
          attrs.put("userId", userId); attrs.put("workspaceId", workspaceId); return true;
        } catch (Exception e) { return false; }
      }
      @Override public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler handler, Exception ex) {}
    }).setAllowedOriginPatterns(origins().toArray(String[]::new));
  }
}
