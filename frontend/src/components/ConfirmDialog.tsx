interface Props {
  title: string;
  message: string;
  details?: string[];
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({ title, message, details, confirmLabel, cancelLabel = "Cancel", danger, onConfirm, onCancel }: Props) {
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 600, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: "15vh" }}>
      <div style={{ background: "#fff", borderRadius: 8, width: 440, maxWidth: "90vw", boxShadow: "0 8px 32px rgba(0,0,0,0.25)" }}>
        <div style={{ padding: "16px 20px 12px" }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: "#1a3a5c", marginBottom: 10 }}>{title}</div>
          <div style={{ fontSize: 13, color: "#444", lineHeight: 1.5 }}>{message}</div>
          {details && details.length > 0 && (
            <div style={{ marginTop: 10, maxHeight: 160, overflowY: "auto", fontSize: 12, fontFamily: "monospace", color: "#666", background: "#f7f9fc", border: "1px solid #e8e8e8", borderRadius: 4, padding: "6px 10px" }}>
              {details.map(d => <div key={d}>{d}</div>)}
            </div>
          )}
        </div>
        <div style={{ padding: "10px 20px 14px", display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button onClick={onCancel}
            style={{ padding: "6px 16px", border: "1px solid #ccc", borderRadius: 4, background: "#f5f5f5", cursor: "pointer", fontSize: 13 }}>{cancelLabel}</button>
          <button onClick={onConfirm}
            style={{ padding: "6px 16px", border: "none", borderRadius: 4, background: danger ? "#c0392b" : "#1a6fa8", color: "#fff", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
