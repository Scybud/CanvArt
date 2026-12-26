import { toastMsg } from "../components/toast.js";
import { supabase } from "../supabase.js";
import { closeModal } from "https://scybud.github.io/scybud-ui/js/utils/modal.js";
import { setButtonLoading } from "../utils/button.js";
import { sessionReady, sessionState } from "../session.js";

export async function handleContentReport(
  content,
  contentUrl,
  contentUrlId,
  userNameId,
  reasonId,
  reportDetailsId,
  reportBtnId,
) {
  await sessionReady;

  const user = await sessionState.profile;

  const contentUrlEl = document.getElementById(contentUrlId);
  const userNameEl = document.getElementById(userNameId);
  const reasonEl = document.getElementById(reasonId);
  const reportDetailsEl = document.getElementById(reportDetailsId);
  const reportBtnEl = document.getElementById(reportBtnId);
  const userId = user?.id || null;

  if (
    !contentUrlEl ||
    !userNameEl ||
    !reasonEl ||
    !reportDetailsEl ||
    !reportBtnEl
  )
    return;

  contentUrlEl.value = contentUrl;
  userNameEl.value = user?.username || "Guest";

  reportBtnEl.addEventListener("click", async () => {
    const reasonValue = reasonEl.value;
    const reportDetailValue = reportDetailsEl.value;

    if (!reasonValue || !reportDetailValue)
      return toastMsg("Please fill all field marked requried", "error");

    setButtonLoading(reportBtnEl, true);

    try {
      const { data, error } = await supabase.from("content_reports").insert({
        reporter_username: user?.username || "Guest",
        reporter_user_id: user?.id || null,
        content_url: contentUrl,
        target_type: "Artwork",
        target_id: content.id,
        reason: reasonValue,
        details: reportDetailValue,
      });

      if (error) throw error;

      toastMsg(
        "Content reported successfully! We will review and take aproppriate actions when necessary",
        "success",
      );

      reasonEl.value = "";
      reportDetailsEl.value = "";

      closeModal();
    } catch (error) {
      toastMsg("Error reporting content", "error");
      console.error(error);
    } finally {
      setButtonLoading(reportBtnEl, false);
    }
  });
}

export async function handleContentDelete(
  contentId,
  contentTable,
  initDeleteBtn,
  confirmMsg,
) {
  initDeleteBtn.addEventListener("click", () => {
    const modal = document.createElement("div");
    modal.classList.add("modal-container");
    modal.innerHTML = `
  <div id="confirmActionModal" class="confirmActionModal card">
    <p class="modalMessage">${confirmMsg}</p>

    <div class="modalActions">
  <button type="button" class="btn cancel-btn">Cancel</button>
    <button type="button" class="btn danger deleteContent">Yes, delete</button>
    </div>
  </div>
`;

    const container = document.getElementById("modalContainer");
    container.appendChild(modal);

    const cancelBtn = modal.querySelector(".cancel-btn");
    cancelBtn.addEventListener("click", () => {
      closeModal();
    });

    const deleteContentBtn = modal.querySelector(".deleteContent");

    if (!deleteContentBtn) return console.log("Btn not found");

    deleteContentBtn.addEventListener("click", async () => {
      await deleteContent(contentId, contentTable);
    });
  });
}

async function deleteContent(contentId, contentTable) {
  await sessionReady;

  const user = await sessionState?.profile;

  try {
    const { data, error } = await supabase
      .from(contentTable)
      .delete()
      .eq("id", contentId)
      .eq("user_id", user.id);

    if (error) throw error;

    toastMsg("content deleted", "success");
    closeModal();
  } catch (error) {
    toastMsg("Failed to delete", "error");
    console.error(error);
  }
}
// Blocking
export async function blockUser(blockedId) {
  await sessionReady;
  const user = await sessionState.profile;
  if (!user) return toastMsg("Sign in to block", "error");
  const { error } = await supabase.from("blocks").insert({
    blocker_id: user.id,
    blocked_id: blockedId,
  });
  if (error) {
    console.error("Block failed", error);
    return toastMsg("Could not block", "error");
  }
  toastMsg("User blocked", "success");
}

export async function unblockUser(blockedId) {
  await sessionReady;
  const user = await sessionState.profile;
  if (!user) return;
  const { error } = await supabase
    .from("blocks")
    .delete()
    .eq("blocker_id", user.id)
    .eq("blocked_id", blockedId);
  if (error) return toastMsg("Could not unblock", "error");
  toastMsg("User unblocked", "success");
}

export async function fetchBlockedIds() {
  await sessionReady;
  const user = await sessionState.profile;
  if (!user) return [];
  const { data } = await supabase
    .from("blocks")
    .select("blocked_id")
    .eq("blocker_id", user.id);
  return (data || []).map((row) => row.blocked_id);
}

// Blocked list with unblock buttons, render into any container.
export async function renderBlockedList(container) {
  if (!document.getElementById("blockedListStyles")) {
    const style = document.createElement("style");
    style.id = "blockedListStyles";
    style.textContent = `
          .blockedRow{display:flex;align-items:center;justify-content:space-between;gap:var(--space-md,16px);padding:var(--space-sm,10px) var(--space-md,16px);border:1px solid var(--border-primary,#333);border-radius:var(--radius-lg,16px);background:var(--card-bg,#111);color:var(--text-primary,#fff);margin-bottom:var(--space-sm,10px)}
          .blockedRow span{font-weight:var(--font-semibold,600)}
          .blockedRow .btn{flex-shrink:0}`;
    document.head.appendChild(style);
  }
  const ids = await fetchBlockedIds();
  container.innerHTML = "";
  if (!ids.length) {
    container.textContent = "You have not blocked anyone.";
    return;
  }
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, username, name, avatar_url")
    .in("id", ids);
  for (const id of ids) {
    const profile = (profiles || []).find((row) => row.id === id);
    const row = document.createElement("div");
    row.className = "blockedRow";
    const label = document.createElement("span");
    label.textContent = profile ? `@${profile.username}` : "Blocked user";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn";
    btn.textContent = "Unblock";
    btn.addEventListener("click", async () => {
      await unblockUser(id);
      row.remove();
    });
    row.append(label, btn);
    container.appendChild(row);
  }
}
