"use client";

import React, { useEffect, useState } from "react";
import { Bell, Check, Mail, Trash2 } from "lucide-react";
import { examStore, NotificationItem } from "../lib/examStore";
import { AuthUser } from "../lib/auth";

/**
 * The signed-in user's own notifications: a HOD / Dean sees requests from
 * their own staff, a staff member what their own HOD / Dean did with their
 * work. Read / remove applies to this user only.
 */
export default function MyNotificationsPanel({ currentUser }: { currentUser: AuthUser }) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const load = () => setItems(examStore.getNotifications(currentUser));
    load();
    window.addEventListener("exam-cell-store-update", load);
    const timer = window.setInterval(load, 60000); // keeps "x min ago" current
    return () => {
      window.removeEventListener("exam-cell-store-update", load);
      window.clearInterval(timer);
    };
  }, [currentUser]);

  const unread = items.filter((n) => n.status === "Unread").length;
  const visible = showAll ? items : items.slice(0, 6);

  return (
    <section
      style={{ background: "white", border: "1px solid #ede4da", borderRadius: "14px", padding: "16px 18px" }}
      aria-label="My notifications"
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", marginBottom: items.length ? "12px" : 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <Bell size={17} color="#976132" />
          <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#1e293b" }}>My Notifications</h2>
          {unread > 0 && (
            <span style={{ fontSize: "11px", fontWeight: 700, background: "#fee2e2", color: "#dc2626", padding: "2px 8px", borderRadius: "10px" }}>{unread} new</span>
          )}
        </div>
        {unread > 0 && (
          <button
            type="button"
            onClick={() => examStore.markAllNotificationsRead()}
            style={{ background: "none", border: "1px solid #e5d5c5", borderRadius: "8px", padding: "5px 10px", fontSize: "12px", fontWeight: 600, color: "#976132", cursor: "pointer" }}
          >
            Mark all read
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p style={{ margin: "10px 0 0", fontSize: "13px", color: "#64748b" }}>
          No notifications for you yet.{" "}
          {currentUser.role === "STAFF"
            ? "Updates from your HOD and Dean about your syllabus and questions appear here."
            : currentUser.role === "HOD" || currentUser.role === "DEAN"
              ? "Uploads and requests from your own staff appear here and in your Outlook mail."
              : ""}
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {visible.map((n) => (
            <div
              key={n.id}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "10px",
                padding: "10px 12px",
                borderRadius: "10px",
                border: "1px solid #f1ebe4",
                background: n.status === "Unread" ? "#fdf8f3" : "white",
              }}
            >
              <span style={{ width: "8px", height: "8px", borderRadius: "50%", marginTop: "6px", flexShrink: 0, background: n.status === "Unread" ? "#dc2626" : "#cbd5e1" }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "13px", fontWeight: 700, color: "#1e293b" }}>{n.title}</span>
                  <span style={{ fontSize: "11px", color: "#94a3b8", whiteSpace: "nowrap" }}>{n.timeAgo}</span>
                </div>
                <div style={{ fontSize: "12.5px", color: "#475569", marginTop: "3px", lineHeight: 1.45, overflowWrap: "anywhere" }}>{n.description}</div>
                {n.senderName && (
                  <div style={{ fontSize: "11px", color: "#94a3b8", marginTop: "4px", display: "flex", alignItems: "center", gap: "4px" }}>
                    <Mail size={11} /> From {n.senderName}
                    {n.senderEmail ? ` (${n.senderEmail})` : ""}
                  </div>
                )}
              </div>
              <div style={{ display: "flex", gap: "4px", flexShrink: 0 }}>
                {n.status === "Unread" && (
                  <button
                    type="button"
                    title="Mark read"
                    aria-label="Mark read"
                    onClick={() => examStore.markNotificationRead(n.id)}
                    style={{ background: "none", border: "none", padding: "4px", cursor: "pointer", color: "#059669" }}
                  >
                    <Check size={15} />
                  </button>
                )}
                <button
                  type="button"
                  title="Remove"
                  aria-label="Remove notification"
                  onClick={() => examStore.deleteNotification(n.id)}
                  style={{ background: "none", border: "none", padding: "4px", cursor: "pointer", color: "#94a3b8" }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
          {items.length > 6 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              style={{ alignSelf: "center", background: "none", border: "none", color: "#976132", fontSize: "12.5px", fontWeight: 600, cursor: "pointer" }}
            >
              {showAll ? "Show fewer" : `Show all ${items.length}`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
