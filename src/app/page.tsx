"use client";

import { useMemo, useState } from "react";

type Message = {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  files?: string[];
  report?: {
    batchLine?: string;
    decision?: string;
    files?: Array<{
      filename: string;
      emoji?: string;
      score?: number;
      status?: string;
      problems?: string[];
    }>;
  };
};

const WEBHOOK_URL =
  process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL ??
  "";

function getReplyText(payload: unknown) {
  if (!payload) return "";
  if (typeof payload === "string") return payload;
  if (typeof payload === "object") {
    const data = payload as Record<string, unknown>;
    const candidates = ["reply", "message", "text", "output", "result"];
    for (const key of candidates) {
      const value = data[key];
      if (typeof value === "string") return value;
    }
  }
  return JSON.stringify(payload, null, 2);
}

function parseQaReport(payload: unknown): Message["report"] | null {
  if (!Array.isArray(payload) || payload.length === 0) return null;
  const first = payload[0] as Record<string, unknown>;
  const files = Array.isArray(first.files) ? first.files : [];
  const batch = (first.batch ?? {}) as Record<string, unknown>;

  const reportFiles = files
    .map((entry) => {
      const file = entry as Record<string, unknown>;
      const rating = (file.rating ?? {}) as Record<string, unknown>;
      const rawProblems = Array.isArray(file.problems)
        ? (file.problems as Array<unknown>)
        : [];
      const problems = rawProblems.map((p) => {
        if (typeof p === "string") return p;
        if (typeof p === "number") return String(p);
        if (p && typeof p === "object") return JSON.stringify(p);
        return String(p);
      });
      return {
        filename: String(file.filename ?? "unknown"),
        emoji: typeof rating.emoji === "string" ? rating.emoji : undefined,
        score: typeof rating.score === "number" ? rating.score : undefined,
        status: typeof file.status === "string" ? file.status : undefined,
        problems: problems.length ? problems : undefined
      };
    })
    .filter((file) => file.filename);

  if (!reportFiles.length && !first.finalMessage) return null;

  const batchLine =
    typeof batch.batchEmoji === "string" && typeof batch.batchScore === "number"
      ? `${batch.batchEmoji} ${batch.batchScore}/10`
      : undefined;
  const decision =
    typeof batch.decision === "string" ? batch.decision : undefined;

  return {
    batchLine,
    decision,
    files: reportFiles.length ? reportFiles : undefined
  };
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      text:
        "Send images for QA. I will return a short report after processing."
    }
  ]);
  const [files, setFiles] = useState<FileList | null>(null);
  const [processing, setProcessing] = useState(false);

  const fileNames = useMemo(
    () => (files ? Array.from(files).map((file) => file.name) : []),
    [files]
  );

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (processing) return;
    if (fileNames.length === 0) return;
    if (!WEBHOOK_URL) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "system",
          text:
            "Set NEXT_PUBLIC_N8N_WEBHOOK_URL to your n8n webhook URL before sending files."
        }
      ]);
      return;
    }

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      text: "Uploaded images",
      files: fileNames.length ? fileNames : undefined
    };

    setMessages((prev) => [...prev, userMessage]);
    setProcessing(true);

    try {
      const formData = new FormData();
      if (files) {
        Array.from(files).forEach((file) => {
          formData.append("files", file, file.name);
        });
      }

      const response = await fetch(WEBHOOK_URL, {
        method: "POST",
        body: formData
      });

      let replyText = "";
      let report: Message["report"] | null = null;
      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        const json = await response.json();
        report = parseQaReport(json);
        replyText = getReplyText(json);
      } else {
        replyText = await response.text();
      }

      if (!response.ok) {
        throw new Error(replyText || "Request failed");
      }

      const assistantMessage: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        text: replyText || "(empty response)",
        report: report ?? undefined
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unexpected error";
      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: "system", text: message }
      ]);
    } finally {
      setProcessing(false);
      setFiles(null);
    }
  }

  return (
    <main>
      <div className="app">
        <div className="header">
          <div className="title">Image QA Chat</div>
          <div className="status">
            <span className="status-dot" />
            n8n workflow ready
          </div>
        </div>

        <div className="chat" aria-live="polite">
          {messages.map((message) => (
            <div key={message.id} className={`message ${message.role}`}>
              {!message.report && <div>{message.text}</div>}
              {message.report && (
                <div className="report">
                  {(message.report.batchLine || message.report.decision) && (
                    <div className="report-summary">
                      {message.report.batchLine && (
                        <span>Batch: {message.report.batchLine}</span>
                      )}
                      {message.report.decision && (
                        <span>Decision: {message.report.decision}</span>
                      )}
                    </div>
                  )}
                  {message.report.files && (
                    <div className="report-files">
                      {message.report.files.map((file) => (
                        <div key={file.filename} className="report-file">
                          <div className="report-file-name">
                            <span>{file.filename}</span>
                            {(file.emoji || file.score !== undefined) && (
                              <span className="report-score">
                                {file.emoji ?? ""}{" "}
                                {file.score !== undefined
                                  ? `${file.score}/10`
                                  : ""}
                              </span>
                            )}
                          </div>
                          {(file.status || file.problems?.length) && (
                            <div className="report-file-meta">
                              {file.status && <span>{file.status}</span>}
                              {file.problems?.length
                                ? `Problems: ${file.problems.join(", ")}`
                                : "Problems: None"}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {message.files && (
                <div className="files">
                  {message.files.map((file) => (
                    <span key={file} className="file-chip">
                      {file}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
          {processing && (
            <div className="message system">
              <span className="processing">
                Processing
                <span className="processing-dots">
                  <span />
                  <span />
                  <span />
                </span>
              </span>
            </div>
          )}
        </div>

        <form className="form" onSubmit={handleSubmit}>
          <div className="controls">
            <label className="file-input">
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(event) => setFiles(event.target.files)}
              />
              {fileNames.length
                ? `${fileNames.length} image(s) selected`
                : "Attach images"}
            </label>
            <button className="button" type="submit" disabled={processing}>
              {processing ? "Working..." : "Send"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
