package com.pairwise.api;

import java.util.Map;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@Service
class CodeExecutionService {
  private final RestClient client;
  private static final Map<String, Integer> LANGUAGE_IDS = Map.of(
      "c", 50, "cpp", 54, "java", 62, "javascript", 63, "python", 71);

  CodeExecutionService(@Value("${app.execution-url:https://ce.judge0.com}") String executionUrl) {
    var requestFactory = new SimpleClientHttpRequestFactory();
    requestFactory.setConnectTimeout(Duration.ofSeconds(5));
    requestFactory.setReadTimeout(Duration.ofSeconds(30));
    this.client = RestClient.builder().baseUrl(executionUrl).requestFactory(requestFactory).build();
  }

  Map<String, Object> run(String language, String source, String stdin) {
    Integer languageId = LANGUAGE_IDS.get(language);
    if (languageId == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Run supports C, C++, Java, JavaScript, and Python files.");
    if (source == null || source.isBlank() || source.length() > 50000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Code must be between 1 and 50,000 characters.");
    if (stdin != null && stdin.length() > 20000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Input must be 20,000 characters or fewer.");
    try {
      Map<?, ?> result = client.post()
          .uri("/submissions/?base64_encoded=false&wait=true")
          .contentType(MediaType.APPLICATION_JSON)
          .body(Map.of(
              "language_id", languageId,
              "source_code", source,
              "stdin", stdin == null ? "" : stdin,
              "cpu_time_limit", 5.0,
              "wall_time_limit", 10.0,
              "memory_limit", 128000,
              "enable_network", false))
          .retrieve().body(Map.class);
      if (result == null) throw new IllegalStateException("Runner returned an empty result.");
      return Map.of(
          "stdout", value(result.get("stdout")),
          "stderr", value(result.get("stderr")),
          "compileOutput", value(result.get("compile_output")),
          "message", value(result.get("message")),
          "status", result.get("status") == null ? "Unknown" : String.valueOf(((Map<?, ?>) result.get("status")).get("description")),
          "time", value(result.get("time")),
          "memory", value(result.get("memory")));
    } catch (RestClientException e) {
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The hosted code runner is unavailable right now. Please try again.");
    }
  }

  private String value(Object value) { return value == null ? "" : value.toString(); }
}
