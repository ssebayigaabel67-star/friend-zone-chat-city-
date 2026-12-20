// ==========================================
// FRIENDSZONE LIVE ROOM
// ==========================================

import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
  getFirestore,
  collection,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
  doc,
  updateDoc,
  setDoc,
  where,
  deleteDoc,
  getDoc,
  getDocs,
writeBatch,
  arrayUnion,
  arrayRemove,
  deleteField,
  increment,
  limit
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-storage.js";

// Ranks (shared with the homepage)
import {
  awardMessagePoints,
  showRankCard,
  openRankTable
} from "./ranks.js";

// Music player (shared with the homepage)
import { initMusic } from "./music.js";

// Friends Zone shared features (presence, titles, reports, banners, themes)
import {
  isOnlineNow,
  startPresence,
  watchTitles,
  titleBadgeHTML,
  decorateProfile,
  openReportDialog,
  openThemePicker
} from "./fz-shared.js";

// Countries with flags, gender labels (real-data helpers)
import { countryLabel, genderLabel } from "./fz-validate.js";

// ==========================================
// APP ICONS (SVG, same style as live-room.html)
// icon("name", size, filled?)  ->  <svg> markup
// ==========================================

const ICON_PATHS = {
  chat: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
  heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  userCheck: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/>',
  userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>',
  volumeX: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  ban: '<circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>',
  crown: '<path d="M2 7l5 5 5-8 5 8 5-5-2 13H4L2 7z"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-1.21 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98 1.21 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/>',
  award: '<circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/>',
  smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>',
  reply: '<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
  pin: '<line x1="12" y1="17" x2="12" y2="22"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>'
};

function icon(name, size = 16, filled = false, spaced = false) {
  return `<svg class="ic${filled ? " ic-fill" : ""}${spaced ? " ic-l" : ""}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICON_PATHS[name] || ""}</svg>`;
}

// icon followed by a text label (label must be plain, trusted text)
function iconLabel(name, label, size = 16, filled = false) {
  return icon(name, size, filled, true) + label;
}



// ==========================================
// FIREBASE CONFIG
// ==========================================

const firebaseConfig = {
  apiKey: "AIzaSyAxVyuHiNb-NEeXLfMfaq0RS9ERfahORt4",
  authDomain: "friend-zone-chat-city.firebaseapp.com",
  projectId: "friend-zone-chat-city",
  storageBucket: "friend-zone-chat-city.firebasestorage.app",
  messagingSenderId: "1077723243409",
  appId: "1:1077723243409:web:f030fdcd210f0326d93030",
  measurementId: "G-3RD3QLSF3F"
};


// ==========================================
// INITIALIZE FIREBASE
// ==========================================

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

// Firebase pieces the shared features need
const fzFb = {
  auth,
  db,
  doc,
  getDoc,
  setDoc,
  addDoc,
  collection,
  serverTimestamp
};


// ==========================================
// ELEMENTS
// ==========================================

const messages = document.getElementById("messages");
const messageInput = document.getElementById("messageInput");
const sendBtn = document.getElementById("sendBtn");

const onlineUsersEl = document.getElementById("onlineUsers");
const onlineCount = document.getElementById("onlineCount");
const onlineCountText = document.getElementById("onlineCountText");
const onlinePopover = document.getElementById("onlinePopover");
const closeOnlinePopover = document.getElementById("closeOnlinePopover");
const backBtn = document.getElementById("backBtn");

const imageInput = document.getElementById("imageInput");
const imageBtn = document.getElementById("imageBtn");

const micBtn = document.getElementById("micBtn");
const recordingIndicator = document.getElementById("recordingIndicator");
const recordingTimerEl = document.getElementById("recordingTimer");
const cancelRecordingBtn = document.getElementById("cancelRecordingBtn");
const sendRecordingBtn = document.getElementById("sendRecordingBtn");

const replyPreview = document.getElementById("replyPreview");
const replyPreviewName = document.getElementById("replyPreviewName");
const replyPreviewText = document.getElementById("replyPreviewText");
const cancelReplyBtn = document.getElementById("cancelReplyBtn");

const pinnedBanner = document.getElementById("pinnedBanner");
const pinnedBannerText = document.getElementById("pinnedBannerText");
const unpinBtn = document.getElementById("unpinBtn");

const reactionPicker = document.getElementById("reactionPicker");

const profileModalOverlay = document.getElementById("profileModalOverlay");
const profileModalAvatar = document.getElementById("profileModalAvatar");
const profileModalName = document.getElementById("profileModalName");
const profileModalUsername = document.getElementById("profileModalUsername");
const profileModalStatus = document.getElementById("profileModalStatus");
const profileModalStatusText = document.getElementById("profileModalStatusText");
const liveThemeBtn = document.getElementById("liveThemeBtn");
if (liveThemeBtn) {
  liveThemeBtn.addEventListener("click", () => openThemePicker());
}

const profileModalInfo =
  document.getElementById("profileModalInfo");
const profileModalActions =
  document.getElementById("profileModalActions");
const profileModalNote =
  document.getElementById("profileModalNote");
const profileModalBadges =
  document.getElementById("profileModalBadges");
const profileModalStats =
  document.getElementById("profileModalStats");
const closeProfileModal =
  document.getElementById("closeProfileModal");
// ---- upgrade pack 2 elements ----
const onlineCountHeader = document.getElementById("onlineCountHeader");
const roomTopicLine = document.getElementById("roomTopicLine");

const searchBtn = document.getElementById("searchBtn");
const friendRequestsBtn = document.getElementById("friendRequestsBtn");
const friendRequestsBadge = document.getElementById("friendRequestsBadge");
const roomInfoBtn = document.getElementById("roomInfoBtn");

const memberSearchInput = document.getElementById("memberSearchInput");
const recentlyJoinedEl = document.getElementById("recentlyJoined");
const topContributorsEl = document.getElementById("topContributors");

const announcementBanner = document.getElementById("announcementBanner");
const announcementBannerText = document.getElementById("announcementBannerText");
const announcementDismissBtn = document.getElementById("announcementDismissBtn");

const chatLockedNotice = document.getElementById("chatLockedNotice");

const toastContainer = document.getElementById("toastContainer");

const roomInfoModalOverlay = document.getElementById("roomInfoModalOverlay");
const closeRoomInfoModal = document.getElementById("closeRoomInfoModal");
const roomInfoTopicView = document.getElementById("roomInfoTopicView");
const roomInfoTopicInput = document.getElementById("roomInfoTopicInput");
const roomInfoDescView = document.getElementById("roomInfoDescView");
const roomInfoDescInput = document.getElementById("roomInfoDescInput");
const roomInfoRulesView = document.getElementById("roomInfoRulesView");
const roomInfoRulesInput = document.getElementById("roomInfoRulesInput");
const roomInfoAnnouncementField = document.getElementById("roomInfoAnnouncementField");
const roomInfoAnnouncementInput = document.getElementById("roomInfoAnnouncementInput");
const saveRoomInfoBtn = document.getElementById("saveRoomInfoBtn");
const roomInfoModTools = document.getElementById("roomInfoModTools");
const slowModeToggle = document.getElementById("slowModeToggle");
const slowModeSecondsField = document.getElementById("slowModeSecondsField");
const slowModeSecondsInput = document.getElementById("slowModeSecondsInput");
const lockChatToggle = document.getElementById("lockChatToggle");
const bannedUsersList = document.getElementById("bannedUsersList");
const clearMessagesBtn = document.getElementById("clearMessagesBtn");

const searchModalOverlay = document.getElementById("searchModalOverlay");
const closeSearchModal = document.getElementById("closeSearchModal");
const searchInput = document.getElementById("searchInput");
const searchUsersResults = document.getElementById("searchUsersResults");
const searchMessagesResults = document.getElementById("searchMessagesResults");

const friendRequestsModalOverlay = document.getElementById("friendRequestsModalOverlay");
const closeFriendRequestsModal = document.getElementById("closeFriendRequestsModal");
const friendRequestsList = document.getElementById("friendRequestsList");

const imagePreviewOverlay = document.getElementById("imagePreviewOverlay");
const imagePreviewImg = document.getElementById("imagePreviewImg");
const imageCaptionInput = document.getElementById("imageCaptionInput");
const cancelImagePreview = document.getElementById("cancelImagePreview");
const confirmImagePreview = document.getElementById("confirmImagePreview");
const closeImagePreview = document.getElementById("closeImagePreview");

const imageLightboxOverlay = document.getElementById("imageLightboxOverlay");
const imageLightboxImg = document.getElementById("imageLightboxImg");
const imageLightboxCaption = document.getElementById("imageLightboxCaption");
const closeImageLightbox = document.getElementById("closeImageLightbox");

// Change this to match how your own homepage.html opens a private
// conversation (e.g. a different query param, or a dedicated chat.html).
const PRIVATE_CHAT_URL = "Homepage.html";


// ==============================
// 🤖 FRIENDSZONE AI
// ==============================

const FRIENDSZONE_AI = {
  id: "friendszone_ai",
  name: "FriendsZone AI",
  username: "friendszoneai",
  photoURL: "ai_profile_picture.jpg"
};

function isCallingAI(text) {
  if (!text) return false;
  const message = text.trim().toLowerCase();
  return (
    message.startsWith("ai ") ||
    message.startsWith("ai,") ||
    message.startsWith("ai?") ||
    message.startsWith("ai!") ||
    message.startsWith("hi ai") ||
    message.startsWith("hey ai") ||
    message.startsWith("@ai")
  );
}

// ==========================================
// FRIEND REQUESTS BUTTON
// ==========================================

if (friendRequestsBtn) {
  friendRequestsBtn.addEventListener("click", async () => {

    if (!currentUser) {
      alert("Please sign in first.");
      return;
    }

    if (friendRequestsModalOverlay) {
      friendRequestsModalOverlay.classList.add("show");
    }

    await loadLiveRoomFriendRequests();
  });
}


// ==========================================
// CLOSE FRIEND REQUESTS MODAL
// ==========================================

if (closeFriendRequestsModal) {
  closeFriendRequestsModal.addEventListener("click", () => {

    if (friendRequestsModalOverlay) {
      friendRequestsModalOverlay.classList.remove("show");
    }

  });
}


if (friendRequestsModalOverlay) {
  friendRequestsModalOverlay.addEventListener("click", (event) => {

    if (event.target === friendRequestsModalOverlay) {
      friendRequestsModalOverlay.classList.remove("show");
    }

  });
}
// ==========================================
// LIVE FRIEND REQUEST BADGE
// ==========================================

let stopFriendRequestsListener = null;

function startLiveRoomFriendRequestsListener() {

  if (!currentUser) return;

  // Stop old listener if one exists
  if (stopFriendRequestsListener) {
    stopFriendRequestsListener();
    stopFriendRequestsListener = null;
  }

  const requestsQuery = query(
    collection(db, "friendRequests"),
    where("receiverId", "==", currentUser.uid)
  );

  stopFriendRequestsListener = onSnapshot(
    requestsQuery,
    (snapshot) => {

      const pendingRequests = snapshot.docs.filter(
        (requestDoc) =>
          requestDoc.data().status === "pending"
      );

      const count = pendingRequests.length;

      // Friend request badge is now handled by
// startLiveRoomFriendRequestsListener()
    },
    (error) => {

      console.error(
        "Friend request listener error:",
        error
      );

    }
  );
}
// ==========================================
// LOAD LIVE ROOM FRIEND REQUESTS
// ==========================================

async function loadLiveRoomFriendRequests() {

  if (!currentUser || !friendRequestsList) {
    return;
  }

  friendRequestsList.innerHTML = `
    <div style="padding:20px;text-align:center;">
      Loading friend requests...
    </div>
  `;

  try {

    const requestsQuery = query(
      collection(db, "friendRequests"),
      where("receiverId", "==", currentUser.uid)
    );

    const snapshot = await getDocs(requestsQuery);

    const requests = snapshot.docs.filter(
      (requestDoc) =>
        requestDoc.data().status === "pending"
    );

    if (requests.length === 0) {

      friendRequestsList.innerHTML = `
        <div style="padding:25px;text-align:center;opacity:.7;">
          ${icon("users", 18, false, true)}No pending friend requests
        </div>
      `;

      return;
    }

    friendRequestsList.innerHTML = "";

    for (const requestDoc of requests) {

      const request = requestDoc.data();
      const senderId = request.senderId;

      if (!senderId) continue;

      const userSnap = await getDoc(
        doc(db, "users", senderId)
      );

      if (!userSnap.exists()) continue;

      const user = userSnap.data();

      const name =
        user.name ||
        user.username ||
        "User";

      const username =
        user.username ||
        "";

      const photo =
        user.photoURL ||
        user.profilePicture ||
        user.photo ||
        "https://via.placeholder.com/50";

      const requestDiv =
        document.createElement("div");

      requestDiv.style.cssText = `
        display:flex;
        align-items:center;
        gap:10px;
        padding:12px;
        margin-bottom:10px;
        border-radius:12px;
        background:rgba(255,255,255,.06);
      `;

      requestDiv.innerHTML = `
        <img
          src="${escapeHtml(photo)}"
          alt=""
          style="
            width:48px;
            height:48px;
            border-radius:50%;
            object-fit:cover;
            flex-shrink:0;
          "
        >

        <div style="flex:1;min-width:0;">

          <div style="
            font-weight:700;
            overflow:hidden;
            text-overflow:ellipsis;
            white-space:nowrap;
          ">
            ${escapeHtml(name)}
          </div>

          <div style="
            opacity:.65;
            font-size:13px;
            margin-top:2px;
          ">
            ${username ? "@" + escapeHtml(username) : ""}
          </div>

          <div style="
            font-size:12px;
            opacity:.55;
            margin-top:3px;
          ">
            wants to be your friend
          </div>

        </div>

        <div style="
          display:flex;
          gap:6px;
          flex-shrink:0;
        ">

          <button
            type="button"
            class="live-accept-request"
            style="
              border:0;
              border-radius:9px;
              padding:8px 10px;
              background:#20c997;
              color:white;
              font-weight:700;
              cursor:pointer;
            "
          >
            ${icon("check", 16)}
          </button>

          <button
            type="button"
            class="live-decline-request"
            style="
              border:0;
              border-radius:9px;
              padding:8px 10px;
              background:#ff3b30;
              color:white;
              font-weight:700;
              cursor:pointer;
            "
          >
            ${icon("x", 16)}
          </button>

        </div>
      `;

      // ACCEPT
      requestDiv
        .querySelector(".live-accept-request")
        .addEventListener("click", async () => {

          await acceptLiveRoomFriendRequest(
            requestDoc.id,
            request
          );

          await loadLiveRoomFriendRequests();

        });

      // DECLINE
      requestDiv
        .querySelector(".live-decline-request")
        .addEventListener("click", async () => {

          await declineLiveRoomFriendRequest(
            requestDoc.id
          );

          await loadLiveRoomFriendRequests();

        });

      friendRequestsList.appendChild(
        requestDiv
      );
    }

  } catch (error) {

    console.error(
      "Load Live Room friend requests error:",
      error
    );

    friendRequestsList.innerHTML = `
      <div style="
        padding:20px;
        text-align:center;
        color:#ff6b6b;
      ">
        Could not load friend requests.
      </div>
    `;
  }
}
// ==========================================
// DECLINE LIVE ROOM FRIEND REQUEST
// ==========================================

async function declineLiveRoomFriendRequest(requestId) {

  if (!currentUser || !requestId) {
    return;
  }

  try {

    await deleteDoc(
      doc(
        db,
        "friendRequests",
        requestId
      )
    );

    showToast("❌ Friend request declined.");

  } catch (error) {

    console.error(
      "Decline Live Room friend request error:",
      error
    );

    alert(
      "Could not decline friend request."
    );
  }
}
// ==========================================
// STATE
// ==========================================

let currentUser = null;
// Time this user entered the current Live Room session
const liveRoomSessionStartedAt = Date.now();
let currentUserProfile = {
  name: "User",
  username: "",
  photoURL: ""
};

let replyingTo = null;

// uid -> user data, kept fresh from the online-users listener
const onlineUsersMap = new Map();

// username (lowercase, no @) -> uid, built from online users + messages seen,
// used to resolve @mentions. This only reliably covers users who have been
// online or have posted since this page loaded.
const usernameToUid = new Map();

// Room-wide moderation / pin state, loaded from liveRoom/meta.
// NOTE: this document is not created automatically. To use moderation and
// pinning, create a document at liveRoom/meta with at least:
//   { ownerId: "<uid of the room owner>" }
// and make sure your Firestore security rules only allow the owner/admins
// to write mutedUsers / bannedUsers / admins / pinnedMessage — the checks
// below are for UI purposes only and are NOT a substitute for real rules.
let roomMeta = {
  ownerId: null,
  admins: [],
  mutedUsers: {},
  bannedUsers: [],
  pinnedMessage: null,
  topic: "",
  description: "",
  rules: "",
  removedUsers: {},
  announcement: "",
  slowModeOn: false,
  slowModeSeconds: 10,
  locked: false,
  clearedAt: 0
};

const metaRef = doc(db, "liveRoom", "meta");

// Voice recording state
let mediaRecorder = null;
let recordedChunks = [];
let recordingStream = null;
let recordingStartedAt = 0;
let recordingTimerHandle = null;

// currently playing voice message <audio>, so only one plays at a time
let activeAudioEl = null;

// Own Firestore profile doc (friends / requests / likes / message count),
// kept live via a dedicated listener once we're signed in.
let myUserDoc = {
  friends: [],
  incomingRequests: [],
  outgoingRequests: [],
  likedBy: [],
  messageCount: 0
};

// uid set of the top 5 contributors by message count, for the 🏆 badge
let topContributorUids = new Set();

// Client-side slow-mode tracking (own last send time)
let lastSentAt = 0;

// Pending image (selected but not yet sent — user is adding a caption)
let pendingImageDataUrl = null;

// Messages currently rendered, keyed by id — used by search & by the
// "someone reacted to your message" / "new message" detectors.
const loadedMessages = new Map();

// Guards so we don't toast for the entire history / member list on first load.
let messagesInitialLoadDone = false;
let onlineUsersInitialLoadDone = false;
let previousOnlineUids = new Set();
const recentlyJoinedCache = []; // [{uid,name,photoURL}], newest first, max 8


// ==========================================
// ROLE / MODERATION HELPERS
// ==========================================

const FRIENDSZONE_OWNER_UID =
  "Ur72jn1ON4Z7zVdJAvgM2orOpnl2";

function isOwner(uid) {
  return !!uid && (
    uid === FRIENDSZONE_OWNER_UID ||
    uid === roomMeta.ownerId
  );
}
function isAdmin(uid) {
  return !!uid && Array.isArray(roomMeta.admins) && roomMeta.admins.includes(uid);
}

function isModerator(uid) {
  return isOwner(uid) || isAdmin(uid);
}

function muteExpiry(uid) {
  const value = roomMeta.mutedUsers ? roomMeta.mutedUsers[uid] : null;
  return value === undefined ? null : value;
}

function isMuted(uid) {
  const expiry = muteExpiry(uid);
  if (expiry === null || expiry === undefined) return false;
  if (expiry === 0) return true; // muted indefinitely
  return Date.now() < expiry;
}

function isBanned(uid) {
  return Array.isArray(roomMeta.bannedUsers) && roomMeta.bannedUsers.includes(uid);
}

function remainingSlowModeMs() {
  if (!roomMeta.slowModeOn || !roomMeta.slowModeSeconds) return 0;
  const elapsed = Date.now() - lastSentAt;
  const needed = roomMeta.slowModeSeconds * 1000;
  return elapsed >= needed ? 0 : needed - elapsed;
}
// ==========================================
// CLEAR LIVE ROOM CHAT
// ==========================================

async function clearLiveRoomChat() {

  if (!currentUser) {
    return;
  }

  // Only Owner/Admin can clear the room
  if (!isModerator(currentUser.uid)) {
    alert("Only the owner or admins can clear the chat.");
    return;
  }

  const confirmed = confirm(
    "🗑️ Clear the entire Live Room chat?\n\n" +
    "This will permanently delete all messages for everyone.\n\n" +
    "This action cannot be undone."
  );

  if (!confirmed) {
    return;
  }

  try {

    // Mark when the room was cleared.
    // The Firestore listener can use this timestamp
    // to ignore older messages if necessary.
    await updateDoc(metaRef, {
      clearedAt: Date.now()
    });

    showToast("🧹 Live Room chat cleared.");

  } catch (error) {

    console.error(
      "Clear Live Room error:",
      error
    );

    alert(
      "Could not clear the Live Room chat. " +
      "Check your Firestore rules."
    );
  }
}

// ==========================================
// TOASTS (live notifications)
// ==========================================

function showToast(message, options) {
  if (!toastContainer) return;

  const opts = options || {};
  const toast = document.createElement("div");
  toast.className = "toast";
  // toasts are plain text: drop any leading emoji so no emoji icons show up
  toast.textContent = String(message).replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, "");

  if (opts.onClick) {
    toast.style.cursor = "pointer";
    toast.addEventListener("click", () => {
      opts.onClick();
      dismissToast(toast);
    });
  }

  toastContainer.appendChild(toast);

  const life = opts.duration || 4500;
  const timer = setTimeout(() => dismissToast(toast), life);
  toast.dataset.timer = String(timer);
}

function dismissToast(toast) {
  if (!toast || !toast.isConnected) return;
  clearTimeout(Number(toast.dataset.timer));
  toast.classList.add("fade-out");
  setTimeout(() => toast.remove(), 260);
}


// ==========================================
// UTIL
// ==========================================

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text || "";
  return div.innerHTML;
}

function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.round(totalSeconds || 0));
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// Turns raw text into escaped HTML with @mentions highlighted.
// Returns { html, mentionedUids, mentionsMe }
function renderTextWithMentions(text) {
  const escaped = escapeHtml(text);
  const mentionedUids = [];
  let mentionsMe = false;

  const html = escaped.replace(/@([a-zA-Z0-9_]{2,32})/g, (match, uname) => {
    const uid = usernameToUid.get(uname.toLowerCase());
    if (!uid) return match;

    mentionedUids.push(uid);

    const isMe = currentUser && uid === currentUser.uid;
    if (isMe) mentionsMe = true;

    return `<span class="mention${isMe ? " mention-me" : ""}">@${uname}</span>`;
  });

  return { html, mentionedUids, mentionsMe };
}


// ==========================================
// AUTH + LOAD PROFILE + ONLINE STATUS
// ==========================================

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    alert("Please sign in first.");
    window.location.href = "index.html";
    return;
  }

  currentUser = user;
startLiveRoomFriendRequestsListener();
  console.log("Live Room user:", user.uid);

  const userRef = doc(db, "users", user.uid);

  try {
    const userSnap = await getDoc(userRef);

    if (userSnap.exists()) {
      const userData = userSnap.data();

      currentUserProfile.name = userData.name || userData.username || user.displayName || "User";
      currentUserProfile.username = userData.username || "";
      currentUserProfile.photoURL = userData.photoURL || userData.profilePicture || userData.photo || "";

      console.log("Live Room profile loaded:", currentUserProfile);
    } else {
      currentUserProfile.name = user.displayName || "User";
      currentUserProfile.username = "";
      currentUserProfile.photoURL = user.photoURL || "";
    }

    if (currentUserProfile.username) {
      usernameToUid.set(currentUserProfile.username.toLowerCase(), user.uid);
    }

    await updateDoc(userRef, {
      online: true,
      lastSeen: serverTimestamp()
    });

    console.log("User marked online in Live Room");

    // Keep online/offline status accurate (heartbeat) and load titles
    startPresence({ db, auth, doc, updateDoc, serverTimestamp });
    watchTitles({ db, collection, onSnapshot, doc, getDoc });
  } catch (error) {
    console.error("Could not load profile/update online status:", error);
  }

  // Live-track friends / friend requests / likes / message count on our
  // own profile doc so the header badge and profile popup stay current.
  onSnapshot(
    userRef,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();

      myUserDoc = {
        friends: data.friends || [],
        incomingRequests: data.incomingRequests || [],
        outgoingRequests: data.outgoingRequests || [],
        likedBy: data.likedBy || [],
        messageCount: data.messageCount || 0
      };

      if (friendRequestsBadge) {
        const count = myUserDoc.incomingRequests.length;
        friendRequestsBadge.textContent = String(count);
        friendRequestsBadge.style.display = count > 0 ? "flex" : "none";
      }

      if (friendRequestsModalOverlay && friendRequestsModalOverlay.classList.contains("show")) {
        renderFriendRequests();
      }
    },
    (error) => console.error("Own profile listener error:", error)
  );
});

// ==========================================
// ROOM META (owner/admins, mutes, bans, pin)
// ==========================================

onSnapshot(
  metaRef,
  (snap) => {
    const data = snap.exists() ? snap.data() : {};

    roomMeta = {
      ownerId: data.ownerId || null,
      admins: data.admins || [],
      removedUsers: data.removedUsers || {},
      mutedUsers: data.mutedUsers || {},
      bannedUsers: data.bannedUsers || [],
      pinnedMessage: data.pinnedMessage || null,
      topic: data.topic || "",
      description: data.description || "",
      rules: data.rules || "",
      announcement: data.announcement || "",
      slowModeOn: !!data.slowModeOn,
      slowModeSeconds: data.slowModeSeconds || 10,
      locked: !!data.locked,
      clearedAt: data.clearedAt || 0
    };

    renderPinnedBanner();
    renderAnnouncementBanner();
    updateRoomTopicLine();
    updateChatLockedNotice();
// If the signed-in user was removed after entering this room,
// kick them out — but allow them to join again later.
if (
  currentUser &&
  roomMeta.removedUsers &&
  roomMeta.removedUsers[currentUser.uid] &&
  roomMeta.removedUsers[currentUser.uid] > liveRoomSessionStartedAt
) {
  alert("👋 You have been removed from FriendsZone Live.");
  window.location.href = "index.html";
}
    // If the signed-in user has been banned, boot them out.
    if (currentUser && isBanned(currentUser.uid)) {
      alert("You have been removed from this room.");
      window.location.href = "index.html";
    }
  },
  (error) => {
    console.error("Room meta error:", error);
  }
);

function renderPinnedBanner() {
  if (!roomMeta.pinnedMessage) {
    pinnedBanner.classList.remove("show");
    return;
  }

  const pin = roomMeta.pinnedMessage;
  const label = pin.text || (pin.imageURL ? "Image" : pin.audioURL ? "Voice message" : "Message");
  pinnedBannerText.textContent = `${pin.senderName || "Someone"}: ${label}`;
  pinnedBanner.classList.add("show");
}

function renderAnnouncementBanner() {
  if (!announcementBanner) return;

  if (!roomMeta.announcement) {
    announcementBanner.classList.remove("show");
    return;
  }

  announcementBannerText.textContent = roomMeta.announcement;
  announcementBanner.classList.add("show");
}

if (announcementDismissBtn) {
  announcementDismissBtn.addEventListener("click", () => {
    // Dismiss is per-viewer only — it doesn't clear the banner for everyone.
    announcementBanner.classList.remove("show");
  });
}

function updateRoomTopicLine() {
  if (!roomTopicLine) return;
  roomTopicLine.textContent = roomMeta.topic ? `Topic: ${roomMeta.topic}` : "";
  roomTopicLine.style.display = roomMeta.topic ? "block" : "none";
}

function updateChatLockedNotice() {
  if (!chatLockedNotice) return;

  const uid = currentUser ? currentUser.uid : null;
  const moderator = isModerator(uid);

  if (roomMeta.locked && !moderator) {
    chatLockedNotice.innerHTML = iconLabel("lock", "This room is locked — only the owner/admins can send messages right now.", 14);
    chatLockedNotice.classList.add("show");
  } else if (roomMeta.slowModeOn && !moderator) {
    chatLockedNotice.innerHTML = iconLabel("clock", `Slow mode is on — wait ${Number(roomMeta.slowModeSeconds) || 0}s between messages.`, 14);
    chatLockedNotice.classList.add("show");
  } else {
    chatLockedNotice.classList.remove("show");
  }
}

pinnedBanner.addEventListener("click", (event) => {
  if (event.target === unpinBtn) return;
  const pin = roomMeta.pinnedMessage;
  if (!pin || !pin.id) return;

  const target = document.querySelector(`[data-message-id="${pin.id}"]`);
  if (target) {
    target.scrollIntoView({ behavior: "smooth", block: "center" });
  }
});

unpinBtn.addEventListener("click", async (event) => {
  event.stopPropagation();
  try {
    await updateDoc(metaRef, { pinnedMessage: deleteField() });
  } catch (error) {
    console.error("Unpin error:", error);
    alert("Could not unpin the message.");
  }
});

async function pinMessage(messageId, data) {
  try {
    await setDoc(
      metaRef,
      {
        pinnedMessage: {
          id: messageId,
          text: data.text || "",
          imageURL: data.imageURL || null,
          audioURL: data.audioURL || null,
          senderName: data.senderName || data.username || "User",
          pinnedBy: currentUser ? currentUser.uid : null,
          pinnedAt: Date.now()
        }
      },
      { merge: true }
    );
  } catch (error) {
    console.error("Pin error:", error);
    alert("Could not pin the message.");
  }
}


// ==========================================
// ROOM INFO MODAL (topic / description / rules /
// announcement / slow mode / lock / clear / bans)
// ==========================================

function openRoomInfoModal() {
  const uid = currentUser ? currentUser.uid : null;
  const moderator = isModerator(uid);

  roomInfoTopicView.textContent = roomMeta.topic || "No topic set.";
  roomInfoDescView.textContent = roomMeta.description || "No description yet.";
  roomInfoRulesView.textContent = roomMeta.rules || "No rules have been set.";

  roomInfoTopicInput.value = roomMeta.topic || "";
  roomInfoDescInput.value = roomMeta.description || "";
  roomInfoRulesInput.value = roomMeta.rules || "";
  roomInfoAnnouncementInput.value = roomMeta.announcement || "";

  [roomInfoTopicView, roomInfoDescView, roomInfoRulesView].forEach((el) => {
    el.style.display = moderator ? "none" : "block";
  });
  [roomInfoTopicInput, roomInfoDescInput, roomInfoRulesInput].forEach((el) => {
    el.style.display = moderator ? "block" : "none";
  });

  roomInfoAnnouncementField.style.display = moderator ? "block" : "none";
  saveRoomInfoBtn.style.display = moderator ? "block" : "none";
  roomInfoModTools.style.display = moderator ? "block" : "none";

  if (moderator) {
    slowModeToggle.classList.toggle("on", roomMeta.slowModeOn);
    slowModeSecondsField.style.display = roomMeta.slowModeOn ? "block" : "none";
    slowModeSecondsInput.value = roomMeta.slowModeSeconds || 10;

    lockChatToggle.classList.toggle("on", roomMeta.locked);

    renderBannedUsersList();
  }

  roomInfoModalOverlay.classList.add("show");
}

async function renderBannedUsersList() {
  if (!bannedUsersList) return;

  if (!roomMeta.bannedUsers || roomMeta.bannedUsers.length === 0) {
    bannedUsersList.innerHTML = `<div class="search-empty">No banned users.</div>`;
    return;
  }

  bannedUsersList.innerHTML = `<div class="search-empty">Loading…</div>`;

  const rows = await Promise.all(
    roomMeta.bannedUsers.map(async (uid) => {
      let name = uid;
      let photoURL = "https://via.placeholder.com/28";

      try {
        const snap = await getDoc(doc(db, "users", uid));
        if (snap.exists()) {
          const d = snap.data();
          name = d.name || d.username || uid;
          photoURL = d.photoURL || d.profilePicture || d.photo || photoURL;
        }
      } catch (error) {
        console.warn("Could not load banned user info:", error);
      }

      return { uid, name, photoURL };
    })
  );

  bannedUsersList.innerHTML = "";

  rows.forEach((row) => {
    const el = document.createElement("div");
    el.className = "search-result-row";
    el.innerHTML = `
      <img src="${row.photoURL}" alt="">
      <div class="name" style="flex:1;">${escapeHtml(row.name)}</div>
    `;

    const unbanBtn = document.createElement("button");
    unbanBtn.type = "button";
    unbanBtn.className = "profile-action-btn mute";
    unbanBtn.textContent = "Unban";
    unbanBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await unbanUser(row.uid);
    });

    el.appendChild(unbanBtn);
    bannedUsersList.appendChild(el);
  });
}

async function unbanUser(uid) {
  try {
    await updateDoc(metaRef, { bannedUsers: arrayRemove(uid) });
    renderBannedUsersList();
    showToast("User unbanned.");
  } catch (error) {
    console.error("Unban error:", error);
    alert("Could not unban this user.");
  }
}

if (roomInfoBtn) {
  roomInfoBtn.addEventListener("click", openRoomInfoModal);
}

if (roomTopicLine) {
  roomTopicLine.addEventListener("click", openRoomInfoModal);
}

if (closeRoomInfoModal) {
  closeRoomInfoModal.addEventListener("click", () => roomInfoModalOverlay.classList.remove("show"));
}

if (roomInfoModalOverlay) {
  roomInfoModalOverlay.addEventListener("click", (e) => {
    if (e.target === roomInfoModalOverlay) roomInfoModalOverlay.classList.remove("show");
  });
}

if (slowModeToggle) {
  slowModeToggle.addEventListener("click", async () => {
    const next = !roomMeta.slowModeOn;
    slowModeToggle.classList.toggle("on", next);
    slowModeSecondsField.style.display = next ? "block" : "none";
    try {
      await setDoc(metaRef, { slowModeOn: next }, { merge: true });
    } catch (error) {
      console.error("Slow mode toggle error:", error);
    }
  });
}

if (lockChatToggle) {
  lockChatToggle.addEventListener("click", async () => {
    const next = !roomMeta.locked;
    lockChatToggle.classList.toggle("on", next);
    try {
      await setDoc(metaRef, { locked: next }, { merge: true });
    } catch (error) {
      console.error("Lock chat toggle error:", error);
    }
  });
}

if (saveRoomInfoBtn) {
  saveRoomInfoBtn.addEventListener("click", async () => {
    try {
      await setDoc(
        metaRef,
        {
          topic: roomInfoTopicInput.value.trim(),
          description: roomInfoDescInput.value.trim(),
          rules: roomInfoRulesInput.value.trim(),
          announcement: roomInfoAnnouncementInput.value.trim(),
          slowModeSeconds: Math.max(1, Number(slowModeSecondsInput.value) || 10)
        },
        { merge: true }
      );
      showToast("Room settings saved.");
      roomInfoModalOverlay.classList.remove("show");
    } catch (error) {
      console.error("Save room info error:", error);
      alert("Could not save room settings.");
    }
  });
}
if (clearMessagesBtn) {
  clearMessagesBtn.addEventListener("click", async () => {

    // ==========================================
    // OWNER / ADMIN CHECK
    // ==========================================

    if (!currentUser) {
      return;
    }

    if (!isModerator(currentUser.uid)) {
      alert("Only the owner or admins can clear the chat.");
      return;
    }

    // ==========================================
    // CONFIRMATION
    // ==========================================

    const confirmed = confirm(
      "🗑️ Clear the entire Live Room chat?\n\n" +
      "All messages will be permanently deleted for everyone.\n\n" +
      "This action cannot be undone."
    );

    if (!confirmed) {
      return;
    }

    try {

      // ==========================================
      // GET ALL LIVE ROOM MESSAGES
      // ==========================================

      const messagesRef = collection(
        db,
        "liveRoom",
        "messages",
        "messages"
      );

      const snapshot = await getDocs(messagesRef);

      // ==========================================
      // NOTHING TO DELETE
      // ==========================================

      if (snapshot.empty) {
        await setDoc(
          metaRef,
          {
            clearedAt: Date.now()
          },
          { merge: true }
        );

        showToast("🧹 The Live Room is already empty.");
        return;
      }

      // ==========================================
      // DELETE IN BATCHES
      // Firestore allows max 500 writes per batch.
      // We use 450 for extra safety.
      // ==========================================

      const messageDocs = snapshot.docs;

      for (
        let start = 0;
        start < messageDocs.length;
        start += 450
      ) {

        const batch = writeBatch(db);

        const batchDocs = messageDocs.slice(
          start,
          start + 450
        );

        batchDocs.forEach((messageDoc) => {
          batch.delete(messageDoc.ref);
        });

        await batch.commit();
      }

      // ==========================================
      // RECORD CLEAR TIME
      // ==========================================

      await setDoc(
        metaRef,
        {
          clearedAt: Date.now()
        },
        { merge: true }
      );

      showToast(
        `🧹 ${messageDocs.length} message(s) cleared for everyone.`
      );

    } catch (error) {

      console.error(
        "Clear Live Room error:",
        error
      );

      alert(
        "Could not clear the Live Room.\n\n" +
        "Check your Firestore rules."
      );
    }
  });
}

// ==========================================
// ONLINE POPOVER

// ==========================================

if (onlineCount) {
  onlineCount.addEventListener("click", () => {
    onlinePopover.classList.toggle("show");
  });
}

if (closeOnlinePopover) {
  closeOnlinePopover.addEventListener("click", () => {
    onlinePopover.classList.remove("show");
  });
}

document.addEventListener("click", (event) => {
  if (
    onlinePopover &&
    onlineCount &&
    !onlinePopover.contains(event.target) &&
    !onlineCount.contains(event.target)
  ) {
    onlinePopover.classList.remove("show");
  }

  if (reactionPicker && !reactionPicker.contains(event.target) && !event.target.closest(".add-reaction-btn")) {
    reactionPicker.classList.remove("show");
  }
});


// ==========================================
// LOAD ONLINE USERS
// ==========================================

const onlineUsersQuery = query(
  collection(db, "users"),
  where("online", "==", true)
);

onSnapshot(
  onlineUsersQuery,
  (snapshot) => {
    // Only people with a recent heartbeat count as online
    const freshOnline = snapshot.docs.filter((d) => isOnlineNow(d.data())).length;
    onlineCountText.textContent = `${freshOnline} online`;
    if (onlineCountHeader) onlineCountHeader.innerHTML = iconLabel("users", `${freshOnline} online`, 13);

    onlineUsersMap.clear();
    const currentUids = new Set();

    snapshot.forEach((userDoc) => {
      if (!isOnlineNow(userDoc.data())) return;
      onlineUsersMap.set(userDoc.id, userDoc.data());
      currentUids.add(userDoc.id);
      if (userDoc.data().username) {
        usernameToUid.set(userDoc.data().username.toLowerCase(), userDoc.id);
      }
    });

    // ---- join / leave detection (skipped on the very first snapshot) ----
    if (onlineUsersInitialLoadDone) {
      currentUids.forEach((uid) => {
        if (previousOnlineUids.has(uid)) return;
        if (currentUser && uid === currentUser.uid) return;

        const user = onlineUsersMap.get(uid);
        const name = user.name || user.username || "Someone";

        showToast(`👋 ${name} joined FriendsZone Live`);

        recentlyJoinedCache.unshift({
          uid,
          name,
          photoURL: user.photoURL || user.profilePicture || user.photo || "https://via.placeholder.com/24"
        });
        if (recentlyJoinedCache.length > 8) recentlyJoinedCache.length = 8;
        renderRecentlyJoined();
      });

      previousOnlineUids.forEach((uid) => {
        if (currentUids.has(uid)) return;
        if (currentUser && uid === currentUser.uid) return;
        showToast(`🚪 Someone left FriendsZone Live`);
      });
    }

    previousOnlineUids = currentUids;
    onlineUsersInitialLoadDone = true;

    renderOnlineUsersList(memberSearchInput ? memberSearchInput.value.trim() : "");
  },
  (error) => {
    console.error("Online users error:", error);
  }
);

// Re-draw the list ONLY when something visible changed, and keep the
// scroll position. (Every person's heartbeat triggers this callback, which
// used to rebuild the list and throw the scroll back to the top.)
let lastOnlineSig = "";

function renderOnlineUsersList(filterTerm) {
  const term = (filterTerm || "").toLowerCase();
  const sig =
    term + "||" +
    Array.from(onlineUsersMap.entries())
      .map(([uid, u]) => {
        const rest = Object.assign({}, u);
        delete rest.lastSeen;
        delete rest.online;
        if (rest.photoURL) rest.photoURL = String(rest.photoURL).length;
        return uid + JSON.stringify(rest);
      })
      .join("|");

  if (sig === lastOnlineSig) return;
  lastOnlineSig = sig;

  const scroller = onlineUsersEl.closest(".online-scroll") || onlinePopover;
  const savedTop = scroller ? scroller.scrollTop : 0;

  renderOnlineUsersListNow(filterTerm);

  if (scroller) scroller.scrollTop = savedTop;
}

function renderOnlineUsersListNow(filterTerm) {
  onlineUsersEl.innerHTML = "";

  const term = (filterTerm || "").toLowerCase();
  const entries = Array.from(onlineUsersMap.entries()).filter(([uid, user]) => {
    if (!term) return true;
    const name = (user.name || "").toLowerCase();
    const username = (user.username || "").toLowerCase();
    return name.includes(term) || username.includes(term);
  });

  if (entries.length === 0) {
    onlineUsersEl.innerHTML = `<p class="empty-text">${term ? "No members match your search." : "No one is online yet."}</p>`;
    return;
  }

  entries.forEach(([uid, user]) => {
    const userElement = document.createElement("div");
    userElement.className = "online-user";

    const photo = document.createElement("img");
    photo.className = "online-user-photo";
    photo.src = user.photoURL || user.profilePicture || user.photo || "https://via.placeholder.com/48";
    photo.alt = user.name || user.username || "User";

    const info = document.createElement("div");
    info.className = "online-user-info";

    const name = document.createElement("span");
    name.className = "online-user-name";
    name.textContent = user.name || user.username || "User";
    info.appendChild(name);

    if (user.username) {
      const uname = document.createElement("span");
      uname.className = "online-user-username";
      uname.textContent = "@" + user.username;
      info.appendChild(uname);
    }

    const status = document.createElement("span");
    status.className = "online-user-status";
    status.innerHTML = `<span class="online-status-dot"></span> Online`;
    info.appendChild(status);

    const badges = document.createElement("div");
    badges.className = "online-user-badges";

    if (isOwner(uid)) {
      badges.innerHTML += `<span class="role-badge owner">Owner</span>`;
    } else if (isAdmin(uid)) {
      badges.innerHTML += `<span class="role-badge admin">Admin</span>`;
    }

    if (topContributorUids.has(uid)) {
      badges.innerHTML += `<span class="role-badge admin" title="Top contributor">${icon("trophy", 12)}</span>`;
    }

     if (isMuted(uid)) {
  badges.innerHTML += `
    <span class="muted-badge">
      ${iconLabel("volumeX", "Muted", 12)}
    </span>
  `;
}   

    userElement.appendChild(photo);
    userElement.appendChild(info);
    userElement.appendChild(badges);

    userElement.addEventListener("click", () => {
      openProfilePopup({
        uid,
        name: user.name || user.username || "User",
        username: user.username || "",
        photoURL: photo.src,
        online: true
      });
    });

    onlineUsersEl.appendChild(userElement);
  });
}

if (memberSearchInput) {
  memberSearchInput.addEventListener("input", () => {
    renderOnlineUsersList(memberSearchInput.value.trim());
  });
}

function renderRecentlyJoined() {
  if (!recentlyJoinedEl) return;

  if (recentlyJoinedCache.length === 0) {
    recentlyJoinedEl.innerHTML = "";
    return;
  }

  recentlyJoinedEl.innerHTML = `<div class="modal-section-title" style="margin:0 0 6px;">Recently joined</div>`;

  const list = document.createElement("div");
  list.style.display = "flex";
  list.style.flexWrap = "wrap";
  list.style.gap = "6px";
  list.style.marginBottom = "8px";

  recentlyJoinedCache.forEach((entry) => {
    const chip = document.createElement("div");
    chip.className = "recently-joined-chip";
    chip.innerHTML = `<img src="${entry.photoURL}" alt=""> ${escapeHtml(entry.name)}`;
    chip.addEventListener("click", () => {
      const user = onlineUsersMap.get(entry.uid);
      openProfilePopup({
        uid: entry.uid,
        name: entry.name,
        username: user ? user.username || "" : "",
        photoURL: entry.photoURL,
        online: onlineUsersMap.has(entry.uid)
      });
    });
    list.appendChild(chip);
  });

  recentlyJoinedEl.appendChild(list);
}


// ==========================================
// TOP CONTRIBUTORS (by message count)
// ==========================================

const topContributorsQuery = query(
  collection(db, "users"),
  orderBy("messageCount", "desc"),
  limit(5)
);

onSnapshot(
  topContributorsQuery,
  (snapshot) => {
    topContributorUids = new Set();

    if (!topContributorsEl) return;

    if (snapshot.empty) {
      topContributorsEl.innerHTML = "";
      return;
    }

    const medalColors = ["#f2b600", "#9aa5b1", "#cd7f32", "#8a5cff", "#8a5cff"];
    topContributorsEl.innerHTML = `<div class="modal-section-title" style="margin:0 0 6px;">${iconLabel("trophy", "Top contributors", 15)}</div>`;

    snapshot.forEach((userDoc, index) => {
      const user = userDoc.data();
      const uid = userDoc.id;
      if (!user.messageCount) return;

      topContributorUids.add(uid);

      const row = document.createElement("div");
      row.className = "top-contributors-row";
      row.innerHTML = `
        <span class="medal" style="color:${medalColors[index] || "#8a5cff"}">${icon("award", 18)}</span>
        <img src="${user.photoURL || user.profilePicture || user.photo || "https://via.placeholder.com/24"}" alt="">
        <span class="name">${escapeHtml(user.name || user.username || "User")}</span>
        <span class="count">${user.messageCount} msgs</span>
      `;
      row.addEventListener("click", () => {
        openProfilePopup({
          uid,
          name: user.name || user.username || "User",
          username: user.username || "",
          photoURL: user.photoURL || user.profilePicture || user.photo || "",
          online: onlineUsersMap.has(uid)
        });
      });
      topContributorsEl.appendChild(row);
    });
  },
  (error) => {
    console.error("Top contributors error:", error);
  }
);


// ==========================================
// PROFILE POPUP
// ==========================================

// profileRequestToken guards against a slow Firestore read finishing after
// the user has already opened a different profile (or closed the popup).
let profileRequestToken = 0;

// ==========================================
// AGE FROM DATE OF BIRTH (same as homepage)
// ==========================================

function calcAgeFromDob(dob) {
  if (!dob) return "";
  const birth = new Date(dob);
  if (isNaN(birth.getTime())) return "";
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age >= 0 ? age : "";
}

async function openProfilePopup(user) {
  const uid = user.uid;
  const myToken = ++profileRequestToken;

  // Show basic information immediately
  profileModalAvatar.src = user.photoURL || "https://via.placeholder.com/84";
  profileModalAvatar.alt = user.name || "User";
  profileModalName.textContent = user.name || "User";
  profileModalUsername.textContent = user.username ? "@" + user.username : "";

  let online = user.online !== undefined ? user.online : onlineUsersMap.has(uid);

  profileModalStatus.classList.toggle("offline", !online);
  profileModalStatusText.textContent = online ? "Online" : "Offline";

  profileModalInfo.innerHTML = `<div class="profile-modal-info-empty">Loading details…</div>`;

  profileModalActions.innerHTML = "";
  profileModalNote.style.display = "none";
  if (profileModalBadges) profileModalBadges.innerHTML = "";
  if (profileModalStats) profileModalStats.innerHTML = "";
  profileModalOverlay.classList.add("show");

  // Get complete profile from Firestore
  let fullUser = { ...user };

  try {
    const snap = await getDoc(doc(db, "users", uid));

    if (myToken !== profileRequestToken) return;

    if (snap.exists()) {
      const data = snap.data();

      fullUser = {
        uid,
        name: data.name || data.username || user.name || "User",
        username: data.username || user.username || "",
        photoURL: data.photoURL || data.profilePicture || data.photo || user.photoURL || "",
        email: data.email || "",
        age: calcAgeFromDob(data.dob) || data.age || "",
        country: countryLabel(data) || data.location || "",
        gender: genderLabel(data.gender) || "",
        online: data.online !== undefined ? isOnlineNow(data) : online,
        likesCount: data.likesCount || 0,
        friendsCount: data.friendsCount || 0,
        messageCount: data.messageCount || 0
      };

      // Real friend count + whether I already liked this person
      // (same data the homepage profile popover uses)
      try {
        const friendsSnap = await getDocs(collection(db, "users", uid, "friends"));
        fullUser.friendsCount = friendsSnap.size;
      } catch (e) {
        console.warn("Could not count friends:", e);
      }

      fullUser.likedByMe = false;
      if (currentUser && currentUser.uid !== uid) {
        try {
          const myLike = await getDoc(doc(db, "users", uid, "likes", currentUser.uid));
          fullUser.likedByMe = myLike.exists();
        } catch (e) {
          console.warn("Could not read like status:", e);
        }
      }

      profileModalAvatar.src = fullUser.photoURL || "https://via.placeholder.com/84";
      profileModalName.textContent = fullUser.name;
      profileModalUsername.textContent = fullUser.username ? "@" + fullUser.username : "";

      online = fullUser.online;
      profileModalStatus.classList.toggle("offline", !online);
      profileModalStatusText.textContent = online ? "Online" : "Offline";
    }
  } catch (error) {
    console.error("Could not load full profile:", error);
  }

  if (myToken !== profileRequestToken) return;

  // ==========================================
  // BADGES
  // ==========================================

  if (profileModalBadges) {
    let badgesHtml = "";
    if (isOwner(uid)) badgesHtml += `<span class="role-badge owner">${iconLabel("crown", "Owner", 12)}</span>`;
    else if (isAdmin(uid)) badgesHtml += `<span class="role-badge admin">${iconLabel("shield", "Admin", 12)}</span>`;
    if (topContributorUids.has(uid)) badgesHtml += `<span class="role-badge admin">${iconLabel("trophy", "Top contributor", 12)}</span>`;
    profileModalBadges.innerHTML = badgesHtml;
  }

  // ==========================================
  // STATS
  // ==========================================

  if (profileModalStats) {
    profileModalStats.innerHTML = `
      <div class="profile-modal-stat"><span class="num">${fullUser.messageCount || 0}</span><span class="lbl">Messages</span></div>
      <div class="profile-modal-stat"><span class="num">${fullUser.likesCount || 0}</span><span class="lbl">Likes</span></div>
      <div class="profile-modal-stat"><span class="num">${fullUser.friendsCount || 0}</span><span class="lbl">Friends</span></div>
    `;
  }

  // ==========================================
  // RANK + PROGRESS
  // ==========================================

  showRankCard(
    "profileModalRank",
    db,
    uid,
    {
      tableButton: true,
      currentUid: currentUser ? currentUser.uid : null
    }
  );

  // ==========================================
  // PROFILE INFORMATION
  // ==========================================

  const rows = [
    { label: "Email", value: fullUser.email || "Not provided" },
    { label: "Age", value: fullUser.age || "Not provided" },
    { label: "Country", value: fullUser.country || "Not provided" },
    { label: "Gender", value: fullUser.gender || "Not provided" }
  ];

  profileModalInfo.innerHTML = rows
    .map(
      (row) => `
        <div class="profile-modal-info-row">
          <span class="profile-modal-info-label">${escapeHtml(row.label)}</span>
          <span class="profile-modal-info-value">${escapeHtml(String(row.value))}</span>
        </div>
      `
    )
    .join("");

  // Banner + title + Report / Change-banner button
  decorateProfile({
    root: profileModalAvatar.closest(".profile-modal") || profileModalAvatar.parentElement,
    avatarEl: profileModalAvatar,
    nameEl: profileModalName,
    uid: uid,
    fb: fzFb,
    context: "live",
    displayName: fullUser.name
  });

  // ==========================================
  // ACTIONS
  // ==========================================

  const isSelf = currentUser && uid === currentUser.uid;

  if (!isSelf) {
    const chatBtn = document.createElement("button");
    chatBtn.type = "button";
    chatBtn.className = "profile-action-btn chat";
    chatBtn.innerHTML = iconLabel("chat", "Chat");
    chatBtn.addEventListener("click", () => {
      window.location.href = `${PRIVATE_CHAT_URL}?chat=${encodeURIComponent(uid)}&name=${encodeURIComponent(fullUser.name || "")}`;
    });
    profileModalActions.appendChild(chatBtn);
  }

  if (!isSelf && fullUser.username) {
    const mentionBtn = document.createElement("button");
    mentionBtn.type = "button";
    mentionBtn.className = "profile-action-btn primary";
    mentionBtn.textContent = "@ Mention";
    mentionBtn.addEventListener("click", () => {
      const prefix = messageInput.value && !messageInput.value.endsWith(" ") ? " " : "";
      messageInput.value += `${prefix}@${fullUser.username} `;
      closeProfilePopup();
      messageInput.focus();
    });
    profileModalActions.appendChild(mentionBtn);
  }

  // ---- like ----
  if (!isSelf) {
    const liked = !!fullUser.likedByMe;
    const likeBtn = document.createElement("button");
    likeBtn.type = "button";
    likeBtn.className = "profile-action-btn like" + (liked ? " liked" : "");
    likeBtn.innerHTML = liked ? iconLabel("heart", `Liked (${fullUser.likesCount || 0})`, 16, true) : iconLabel("heart", `Like (${fullUser.likesCount || 0})`);
    likeBtn.addEventListener("click", () => toggleLike(uid, fullUser.name));
    profileModalActions.appendChild(likeBtn);
  }
// ==========================================
// PROFILE LIKE
// ==========================================

async function toggleLike(uid, name) {
  if (!currentUser || !uid) return;

  // Don't allow liking your own profile
  if (uid === currentUser.uid) {
    showToast("You can't like your own profile.");
    return;
  }

  try {
    // Same system as the homepage: users/{uid}/likes/{myUid} + likesCount
    const likeRef = doc(db, "users", uid, "likes", currentUser.uid);
    const likeSnap = await getDoc(likeRef);

    if (likeSnap.exists()) {
      await deleteDoc(likeRef);
      await updateDoc(doc(db, "users", uid), { likesCount: increment(-1) });
      showToast("💔 Like removed.");
    } else {
      await setDoc(likeRef, {
        userId: currentUser.uid,
        timestamp: serverTimestamp()
      });
      await updateDoc(doc(db, "users", uid), { likesCount: increment(1) });
      showToast(`❤️ You liked ${name || "this profile"}!`);
    }

    // Refresh the popup so the count and button update
    openProfilePopup({ uid, name, online: onlineUsersMap.has(uid) });

  } catch (error) {

    console.error("Toggle like error:", error);

    alert(
      "Could not update the like. Check your Firestore rules."
    );
  }
}
  // ---- friend / add friend / accept ----
if (!isSelf) {

  const friendBtn =
    document.createElement("button");

  friendBtn.type = "button";

  friendBtn.className =
    "profile-action-btn friend";

  friendBtn.textContent =
    "Checking...";

  friendBtn.disabled = true;

  profileModalActions.appendChild(
    friendBtn
  );


  // ==============================
  // READ HOMEPAGE FRIEND SYSTEM
  // ==============================

  const status =
    await getLiveRoomFriendStatus(uid);


  if (myToken !== profileRequestToken) {
    return;
  }


  // ==============================
  // ALREADY FRIENDS
  // ==============================

  if (status.friends) {

    friendBtn.innerHTML = iconLabel("userCheck", "Friends");

    friendBtn.disabled = true;

  }


  // ==============================
  // INCOMING REQUEST
  // ==============================

  else if (status.incoming) {

    friendBtn.innerHTML = iconLabel("userCheck", "Accept request");

    friendBtn.disabled = false;

    friendBtn.addEventListener(
      "click",
      async () => {

        friendBtn.disabled = true;

        await acceptLiveRoomFriendRequest(
          status.request.id,
          status.request
        );

        closeProfilePopup();

      }
    );

  }


  // ==============================
  // OUTGOING REQUEST
  // ==============================

  else if (status.outgoing) {

    friendBtn.innerHTML = iconLabel("clock", "Request sent");

    friendBtn.disabled = true;

  }


  // ==============================
  // ADD FRIEND
  // ==============================

  else {

    friendBtn.innerHTML = iconLabel("userPlus", "Add Friend");

    friendBtn.disabled = false;

    friendBtn.addEventListener(
      "click",
      async () => {

        friendBtn.disabled = true;

        friendBtn.innerHTML = iconLabel("clock", "Sending...");

        await sendLiveRoomFriendRequest(
          uid,
          fullUser.name
        );

        closeProfilePopup();

      }
    );

  }

}
// ==========================================
// FRIEND SYSTEM — SAME AS HOMEPAGE
// ==========================================

async function getLiveRoomFriendStatus(uid) {

  if (!currentUser || !uid) {
    return {
      friends: false,
      outgoing: false,
      incoming: false,
      request: null
    };
  }

  const myUid = currentUser.uid;

  try {

    // ==============================
    // CHECK REAL FRIENDSHIP
    // ==============================

    const friendRef = doc(
      db,
      "users",
      myUid,
      "friends",
      uid
    );

    const friendSnap = await getDoc(friendRef);

    if (friendSnap.exists()) {
      return {
        friends: true,
        outgoing: false,
        incoming: false,
        request: null
      };
    }


    // ==============================
    // CHECK OUTGOING REQUEST
    // ==============================

    const outgoingRef = doc(
      db,
      "friendRequests",
      `${myUid}_${uid}`
    );

    const outgoingSnap =
      await getDoc(outgoingRef);

    if (
      outgoingSnap.exists() &&
      outgoingSnap.data().status === "pending"
    ) {

      return {
        friends: false,
        outgoing: true,
        incoming: false,
        request: {
          id: outgoingSnap.id,
          ...outgoingSnap.data()
        }
      };

    }


    // ==============================
    // CHECK INCOMING REQUEST
    // ==============================

    const incomingRef = doc(
      db,
      "friendRequests",
      `${uid}_${myUid}`
    );

    const incomingSnap =
      await getDoc(incomingRef);

    if (
      incomingSnap.exists() &&
      incomingSnap.data().status === "pending"
    ) {

      return {
        friends: false,
        outgoing: false,
        incoming: true,
        request: {
          id: incomingSnap.id,
          ...incomingSnap.data()
        }
      };

    }


    return {
      friends: false,
      outgoing: false,
      incoming: false,
      request: null
    };

  } catch (error) {

    console.error(
      "Friend status error:",
      error
    );

    return {
      friends: false,
      outgoing: false,
      incoming: false,
      request: null
    };

  }
}


// ==========================================
// SEND FRIEND REQUEST
// ==========================================

async function sendLiveRoomFriendRequest(
  uid,
  name
) {

  if (!currentUser || !uid) {
    return;
  }

  if (uid === currentUser.uid) {
    showToast("You cannot add yourself.");
    return;
  }

  try {

    // ==============================
    // CHECK IF ALREADY FRIENDS
    // ==============================

    const friendRef = doc(
      db,
      "users",
      currentUser.uid,
      "friends",
      uid
    );

    const friendSnap =
      await getDoc(friendRef);

    if (friendSnap.exists()) {

      showToast("You are already friends.");
      return;

    }


    // ==============================
    // HOMEPAGE REQUEST ID
    // ==============================

    const requestId =
      currentUser.uid + "_" + uid;

    const requestRef = doc(
      db,
      "friendRequests",
      requestId
    );


    // ==============================
    // CHECK EXISTING REQUEST
    // ==============================

    const requestSnap =
      await getDoc(requestRef);

    if (requestSnap.exists()) {

      const existing =
        requestSnap.data();

      if (existing.status === "pending") {
        showToast("⏳ Friend request already sent.");
        return;
      }

    }


    // ==============================
    // CREATE REQUEST
    // ==============================

    await setDoc(
      requestRef,
      {
        senderId:
          currentUser.uid,

        receiverId:
          uid,

        status:
          "pending",

        timestamp:
          serverTimestamp()
      }
    );


    showToast(
      `🤝 Friend request sent to ${name || "this user"}!`
    );

  } catch (error) {

    console.error(
      "Live Room friend request error:",
      error
    );

    alert(
      "Could not send friend request."
    );

  }
}


// ==========================================
// ACCEPT FRIEND REQUEST
// ==========================================

async function acceptLiveRoomFriendRequest(
  requestId,
  request
) {

  if (!currentUser) {
    return;
  }

  try {

    const currentUserId =
      currentUser.uid;

    const senderId =
      request.senderId;


    if (!senderId || !requestId) {
      return;
    }


    // ==============================
    // SECURITY CHECK
    // ==============================

    if (
      request.receiverId !==
      currentUserId
    ) {

      alert(
        "This friend request is not for you."
      );

      return;

    }


    if (
      request.status !==
      "pending"
    ) {

      showToast(
        "This request is no longer pending."
      );

      return;

    }


    // ==============================
    // CHECK IF ALREADY FRIENDS
    // ==============================

    const existingFriendRef =
      doc(
        db,
        "users",
        currentUserId,
        "friends",
        senderId
      );

    const existingFriendSnap =
      await getDoc(existingFriendRef);

    if (existingFriendSnap.exists()) {

      showToast(
        "You are already friends."
      );

      return;

    }


    // ==============================
    // CREATE FRIEND LINK — ME
    // ==============================

    await setDoc(
      doc(
        db,
        "users",
        currentUserId,
        "friends",
        senderId
      ),
      {
        userId:
          senderId,

        since:
          serverTimestamp()
      }
    );


    // ==============================
    // CREATE FRIEND LINK — OTHER USER
    // ==============================

    await setDoc(
      doc(
        db,
        "users",
        senderId,
        "friends",
        currentUserId
      ),
      {
        userId:
          currentUserId,

        since:
          serverTimestamp()
      }
    );


    // ==============================
    // UPDATE FRIEND COUNTS
    // ==============================

    await updateDoc(
      doc(
        db,
        "users",
        currentUserId
      ),
      {
        friendsCount:
          increment(1)
      }
    );


    await updateDoc(
      doc(
        db,
        "users",
        senderId
      ),
      {
        friendsCount:
          increment(1)
      }
    );


    // ==============================
    // MARK REQUEST ACCEPTED
    // ==============================

    await updateDoc(
      doc(
        db,
        "friendRequests",
        requestId
      ),
      {
        status:
          "accepted"
      }
    );


    showToast(
      "🎉 Friend request accepted!"
    );

  } catch (error) {

    console.error(
      "Live Room accept friend request error:",
      error
    );

    alert(
      "Could not accept friend request."
    );

  }
}
  // ==========================================
  // MODERATOR ACTIONS
  // ==========================================

  const currentUid = currentUser ? currentUser.uid : null;
  const canModerate = isModerator(currentUid) && !isSelf && !isOwner(uid);

  if (canModerate) {
    const muted = isMuted(uid);

    const muteBtn = document.createElement("button");
    muteBtn.type = "button";
    muteBtn.className = "profile-action-btn mute";
    muteBtn.innerHTML = muted ? iconLabel("volume", "Unmute") : iconLabel("volumeX", "Mute (15m)");
    muteBtn.addEventListener("click", () => {
      if (muted) unmuteUser(uid);
      else muteUser(uid, 15);
      closeProfilePopup();
    });
    profileModalActions.appendChild(muteBtn);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "profile-action-btn remove";
    removeBtn.innerHTML = iconLabel("shield", "Remove");
    removeBtn.addEventListener("click", () => {
      const confirmed = confirm(`Remove ${fullUser.name || "this user"} from the room?`);
      if (confirmed) {
        removeUser(uid);
        closeProfilePopup();
      }
    });
    profileModalActions.appendChild(removeBtn);

    const banBtn = document.createElement("button");
banBtn.type = "button";
banBtn.className = "profile-action-btn remove";
banBtn.innerHTML = iconLabel("ban", "Ban");

banBtn.addEventListener("click", async () => {

  const confirmed = confirm(
    `Ban ${fullUser.name || "this user"}?\n\nThey will be removed from the Live Room and won't be able to rejoin until an admin unbans them.`
  );

  if (!confirmed) return;

  await banUser(uid);

  closeProfilePopup();
});

profileModalActions.appendChild(banBtn);
    profileModalNote.style.display = "block";
  }
}

// ==========================================
// MUSIC BUTTON (header)
// ==========================================

initMusic("musicBtn");


// ==========================================
// RANK TABLE BUTTON (header)
// ==========================================

const rankTableBtn = document.getElementById("rankTableBtn");

if (rankTableBtn) {
  rankTableBtn.addEventListener("click", () => {
    openRankTable(db, currentUser ? currentUser.uid : null);
  });
}


// ==========================================
// CLOSE PROFILE POPUP
// ==========================================
function closeProfilePopup() {
  if (profileModalOverlay) {
    profileModalOverlay.classList.remove("show");
  }
}
if (closeProfileModal) {
  closeProfileModal.addEventListener(
    "click",
    closeProfilePopup);}
if (profileModalOverlay) {
  profileModalOverlay.addEventListener(
    "click",
    (event) => {
      if (event.target === profileModalOverlay) {
        closeProfilePopup();
 }});}
// ==========================================
// MODERATION ACTIONS
// ==========================================

async function muteUser(uid, minutes) {
  const expiry = Date.now() + minutes * 60 * 1000;

  try {
    await updateDoc(metaRef, {
      [`mutedUsers.${uid}`]: expiry
    });

    showToast(`User muted for ${minutes} minutes.`);
  } catch (error) {
    console.error("Mute error:", error);
    alert("Could not mute this user.");
  }
}
async function unmuteUser(uid) {
  try {
    await updateDoc(metaRef, {
      [`mutedUsers.${uid}`]: deleteField()
    });

    showToast("User unmuted.");
  } catch (error) {
    console.error("Unmute error:", error);
    alert("Could not unmute this user.");
  }
}

async function removeUser(uid) {
  if (!uid) return;

  if (!isModerator(currentUser.uid)) return;

  if (isOwner(uid)) {
    alert("You cannot remove the room owner.");
    return;
  }

  const confirmed = confirm(
    "Remove this user from FriendsZone Live?\n\nThey will be kicked out, but they can join again."
  );

  if (!confirmed) return;

  try {

    // Create a temporary removal timestamp.
    await updateDoc(metaRef, {
      [`removedUsers.${uid}`]: Date.now()
    });

    // Try to mark the user offline.
    try {
      await updateDoc(
        doc(db, "users", uid),
        {
          online: false,
          lastSeen: serverTimestamp()
        }
      );
    } catch (innerError) {
      console.warn(
        "Could not force-offline removed user:",
        innerError
      );
    }

    showToast("👋 User removed from Live Room.");

    closeProfilePopup();

  } catch (error) {

    console.error(
      "Remove user error:",
      error
    );

    alert(
      "Could not remove this user. Check Firestore rules."
    );
  }
}
// ==========================================
// BAN USER
// ==========================================

async function banUser(uid) {
  if (!uid) return;

  try {

    await updateDoc(metaRef, {
      bannedUsers: arrayUnion(uid)
    });

    // Try to mark the banned user offline.
    try {
      await updateDoc(
        doc(db, "users", uid),
        {
          online: false
        }
      );
    } catch (innerError) {
      console.warn(
        "Could not force-offline banned user:",
        innerError
      );
    }

    showToast("⛔ User has been banned.");

  } catch (error) {

    console.error("Ban error:", error);

    alert(
      "Could not ban this user."
    );
  }
}

// ==========================================
// REACTIONS
// ==========================================

let reactionPickerTargetId = null;

function openReactionPicker(anchorEl, messageId) {
  reactionPickerTargetId = messageId;

  const rect = anchorEl.getBoundingClientRect();
  reactionPicker.style.top = `${window.scrollY + rect.top - 46}px`;
  reactionPicker.style.left = `${Math.max(8, window.scrollX + rect.left - 120)}px`;
  reactionPicker.classList.add("show");
}

reactionPicker.addEventListener("click", async (event) => {
  const btn = event.target.closest("button[data-emoji]");
  if (!btn || !reactionPickerTargetId) return;

  await toggleReaction(reactionPickerTargetId, btn.dataset.emoji);
  reactionPicker.classList.remove("show");
});

async function toggleReaction(messageId, emoji) {
  if (!currentUser) return;

  const msgRef = doc(db, "liveRoom", "messages", "messages", messageId);

  try {
    const snap = await getDoc(msgRef);
    if (!snap.exists()) return;

    const data = snap.data();
    const current = (data.reactions && data.reactions[emoji]) || [];
    const alreadyReacted = current.includes(currentUser.uid);

    await updateDoc(msgRef, {
      [`reactions.${emoji}`]: alreadyReacted ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid)
    });
      } catch (error) {
    console.error("🔥 REACTION ERROR:", error);
    alert("Reaction failed: " + error.message);
  }
}


// ==========================================
// START / CANCEL REPLY
// ==========================================

function startReply(messageData, messageId) {
  replyingTo = {
    id: messageId,
    senderId: messageData.senderId || "",
    senderName: messageData.senderName || messageData.username || "User",
    text: messageData.text || (messageData.imageURL ? "Image" : messageData.audioURL ? "Voice message" : "")
  };

  replyPreviewName.textContent = "Replying to " + replyingTo.senderName;
  replyPreviewText.textContent = replyingTo.text;
  replyPreview.style.display = "flex";
  messageInput.focus();
}

function cancelReply() {
  replyingTo = null;
  replyPreview.style.display = "none";
  replyPreviewName.textContent = "Replying to";
  replyPreviewText.textContent = "";
}

if (cancelReplyBtn) {
  cancelReplyBtn.addEventListener("click", cancelReply);
}


// ==========================================
// COMPRESS IMAGE
// ==========================================

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (event) => {
      const img = new Image();

      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxWidth = 800;
        const maxHeight = 800;

        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        resolve(canvas.toDataURL("image/jpeg", 0.7));
      };

      img.onerror = reject;
      img.src = event.target.result;
    };

    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}


// ==========================================
// SEND MESSAGE
// ==========================================

async function sendMessage() {
  if (!currentUser) {
    alert("Please wait for your account to load.");
    return;
  }

  if (isMuted(currentUser.uid)) {
    alert("You've been muted in this room and can't send messages right now.");
    return;
  }

  const text = messageInput.value.trim();
  if (!text) return;

  try {

    // ==========================================
    // GET MENTIONS
    // ==========================================

    const { mentionedUids } =
      renderTextWithMentions(text);


    // ==========================================
    // SEND USER MESSAGE
    // ==========================================

    await addDoc(
      collection(
        db,
        "liveRoom",
        "messages",
        "messages"
      ),
      {
        senderId:
          currentUser.uid,

        senderName:
          currentUserProfile.name,

        username:
          currentUserProfile.username,

        photoURL:
          currentUserProfile.photoURL,

        text:
          text,

        mentions:
          mentionedUids,

        reactions:
          {},

        timestamp:
          serverTimestamp(),

        replyTo:
          replyingTo
            ? {
                id:
                  replyingTo.id,

                senderName:
                  replyingTo.senderName,

                text:
                  replyingTo.text
              }
            : null
      }
    );

    // Rank points (+3 per message)
    awardMessagePoints(db, currentUser.uid, text);


    // ==========================================
    // FRIENDSZONE AI
    // ==========================================

    if (isCallingAI(text)) {

      // ========================================
      // REMOVE AI TRIGGER
      // ========================================

      const aiQuestion =
        text
          .replace(
            /^@ai[\s,:!?-]*/i,
            ""
          )
          .replace(
            /^hi ai[\s,:!?-]*/i,
            ""
          )
          .replace(
            /^hey ai[\s,:!?-]*/i,
            ""
          )
          .replace(
            /^ai[\s,:!?-]*/i,
            ""
          )
          .trim();


      // ========================================
      // DEFAULT QUESTION
      // ========================================

      const finalQuestion =
        aiQuestion ||
        "Say hello to the user and ask how you can help.";


      // ========================================
      // CALL FRIENDSZONE AI
      // ========================================

      const response =
        await fetch(
          "/api/ask-ai",
          {
            method:
              "POST",

            headers: {
              "Content-Type":
                "application/json",

              "Authorization":
                `Bearer ${await currentUser.getIdToken()}`
            },

            body:
              JSON.stringify({
                question:
                  finalQuestion
              })
          }
        );


      // ========================================
      // READ RESPONSE
      // ========================================

      const data =
        await response.json();


      // ========================================
      // CHECK RESPONSE
      // ========================================

      if (
        !response.ok ||
        !data.success
      ) {

        console.error(
          "FriendsZone AI error:",
          data
        );

        throw new Error(
          data.error ||
          "FriendsZone AI could not respond."
        );
      }


      // ========================================
      // IMPORTANT
      // ========================================
      //
      // The /api/ask-ai endpoint already saves
      // the FriendsZone AI response to Firestore.
      //
      // DO NOT use addDoc() here for the AI.
      //
      // Otherwise the AI response will appear twice.
      // ========================================

      console.log(
        "🤖 FriendsZone AI replied:",
        data.answer
      );
    }


    // ==========================================
    // CLEAR INPUT
    // ==========================================

    messageInput.value = "";


    // ==========================================
    // CANCEL REPLY
    // ==========================================

    cancelReply();


    // ==========================================
    // FOCUS INPUT
    // ==========================================

    messageInput.focus();


  } catch (error) {

    console.error(
      "Send message error:",
      error
    );

    alert(
      error?.message ||
      "Could not send the message."
    );
  }
}

// ==========================================
// SEND IMAGE
// ==========================================

async function sendImage(file) {
  if (!currentUser) {
    alert("Please wait for your account to load.");
    return;
  }

  if (isMuted(currentUser.uid)) {
    alert("You've been muted in this room and can't send messages right now.");
    return;
  }

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Please select an image.");
    return;
  }

  try {
    console.log("Compressing image...");
    const imageData = await compressImage(file);

    if (imageData.length > 700000) {
      alert("This image is too large. Please choose a smaller image.");
      return;
    }

    await addDoc(
      collection(db, "liveRoom", "messages", "messages"),
      {
        senderId: currentUser.uid,
        senderName: currentUserProfile.name,
        username: currentUserProfile.username,
        photoURL: currentUserProfile.photoURL,
        imageURL: imageData,
        text: "",
        reactions: {},
        timestamp: serverTimestamp(),
        replyTo: replyingTo
          ? { id: replyingTo.id, senderName: replyingTo.senderName, text: replyingTo.text }
          : null
      }
    );

    cancelReply();
    console.log("Image sent successfully");
  } catch (error) {
    console.error("Send image error:", error);
    alert("Could not send the image.");
  }
}

if (imageBtn) {
  imageBtn.addEventListener("click", () => imageInput.click());
}

if (imageInput) {
  imageInput.addEventListener("change", async () => {
    const file = imageInput.files[0];
    if (!file) return;
    await sendImage(file);
    imageInput.value = "";
  });
}


// ==========================================
// VOICE MESSAGES
// ==========================================

async function startRecording() {
  if (!currentUser) {
    alert("Please wait for your account to load.");
    return;
  }

  if (isMuted(currentUser.uid)) {
    alert("You've been muted in this room and can't send messages right now.");
    return;
  }

  if (!navigator.mediaDevices || !window.MediaRecorder) {
    alert("Voice messages aren't supported in this browser.");
    return;
  }

  try {
    recordingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    console.error("Microphone error:", error);
    if (error && (error.name === "NotAllowedError" || error.name === "SecurityError")) {
      alert("Microphone is blocked. Allow the microphone for this site in your browser or phone settings, then try again.");
    } else if (error && error.name === "NotFoundError") {
      alert("No microphone was found on this device.");
    } else {
      alert("Could not access your microphone.");
    }
    return;
  }

  recordedChunks = [];

  // Pick a format this device can really record AND play back.
  // (iPhones record MP4/AAC, Android records WebM — labelling an
  //  iPhone recording as WebM made it impossible to play.)
  let chosenMime = "";
  const mimeCandidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus"
  ];
  if (window.MediaRecorder && typeof MediaRecorder.isTypeSupported === "function") {
    for (const candidate of mimeCandidates) {
      if (MediaRecorder.isTypeSupported(candidate)) {
        chosenMime = candidate;
        break;
      }
    }
  }
  mediaRecorder = chosenMime
    ? new MediaRecorder(recordingStream, { mimeType: chosenMime })
    : new MediaRecorder(recordingStream);

  mediaRecorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) recordedChunks.push(event.data);
  };

  mediaRecorder.start();
  recordingStartedAt = Date.now();

  micBtn.classList.add("recording");
  recordingIndicator.classList.add("show");
  recordingTimerEl.textContent = "0:00";

  recordingTimerHandle = setInterval(() => {
    const elapsed = (Date.now() - recordingStartedAt) / 1000;
    recordingTimerEl.textContent = formatDuration(elapsed);

    // Safety cap so voice notes can't grow unbounded.
    if (elapsed >= 120) {
      stopRecording(true);
    }
  }, 250);
}

function stopRecordingTracks() {
  if (recordingStream) {
    recordingStream.getTracks().forEach((track) => track.stop());
    recordingStream = null;
  }
  clearInterval(recordingTimerHandle);
  micBtn.classList.remove("recording");
  recordingIndicator.classList.remove("show");
}

function stopRecording(shouldSend) {
  if (!mediaRecorder) return;

  const durationSeconds = (Date.now() - recordingStartedAt) / 1000;
  const recorderMime = ((mediaRecorder && mediaRecorder.mimeType) || "audio/webm").split(";")[0];

  mediaRecorder.onstop = async () => {
    stopRecordingTracks();

    if (!shouldSend) {
      recordedChunks = [];
      mediaRecorder = null;
      return;
    }

    if (recordedChunks.length === 0) {
      mediaRecorder = null;
      return;
    }

    const blob = new Blob(recordedChunks, { type: recorderMime });
    recordedChunks = [];
    mediaRecorder = null;

    await sendVoiceMessage(blob, durationSeconds);
  };

  mediaRecorder.stop();
}

async function sendVoiceMessage(blob, durationSeconds) {
  try {
    const audioType = blob.type || "audio/webm";
    const audioExt = audioType.includes("mp4") ? "m4a" : audioType.includes("ogg") ? "ogg" : "webm";
    const path = `liveRoomAudio/${currentUser.uid}/${Date.now()}.${audioExt}`;
    const audioRef = storageRef(storage, path);

    // contentType makes sure the browser can play the file back
    await uploadBytes(audioRef, blob, { contentType: audioType });
    const audioURL = await getDownloadURL(audioRef);

    await addDoc(
      collection(db, "liveRoom", "messages", "messages"),
      {
        senderId: currentUser.uid,
        senderName: currentUserProfile.name,
        username: currentUserProfile.username,
        photoURL: currentUserProfile.photoURL,
        audioURL: audioURL,
        audioDuration: durationSeconds,
        text: "",
        reactions: {},
        timestamp: serverTimestamp(),
        replyTo: replyingTo
          ? { id: replyingTo.id, senderName: replyingTo.senderName, text: replyingTo.text }
          : null
      }
    );

    cancelReply();
    console.log("Voice message sent");
  } catch (error) {
    console.error("Send voice message error:", error);
    const code = error && error.code ? error.code : "";
    if (code === "storage/unauthorized") {
      alert("Voice message blocked by Firebase Storage rules. The owner needs to allow uploads to liveRoomAudio/.");
    } else {
      alert("Could not send the voice message. " + (code || ""));
    }
  }
}

if (micBtn) {
  micBtn.addEventListener("click", () => {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      stopRecording(true);
    } else {
      startRecording();
    }
  });
}

if (cancelRecordingBtn) {
  cancelRecordingBtn.addEventListener("click", () => stopRecording(false));
}

if (sendRecordingBtn) {
  sendRecordingBtn.addEventListener("click", () => stopRecording(true));
}


// ==========================================
// SEND BUTTON / ENTER TO SEND
// ==========================================

sendBtn.addEventListener("click", sendMessage);

messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    sendMessage();
  }
});


// ==========================================
// LOAD LIVE MESSAGES
// ==========================================

const messagesQuery = query(
  collection(db, "liveRoom", "messages", "messages"),
  orderBy("timestamp", "asc")
);

onSnapshot(
  messagesQuery,
  (snapshot) => {
    messages.innerHTML = "";

    snapshot.forEach((messageDoc) => {
      const data = messageDoc.data();
      const messageId = messageDoc.id;

      // Track sender identity for @mention lookups.
      if (data.username) {
        usernameToUid.set(data.username.toLowerCase(), data.senderId);
      }

      // ======================================
      // MESSAGE CONTAINER
      // ======================================

      const message = document.createElement("div");
      message.className = "public-message";
      message.dataset.messageId = messageId;

      // ======================================
      // PROFILE IMAGE
      // ======================================

      const avatar = document.createElement("img");
      avatar.className = "public-message-avatar";
      avatar.src = data.photoURL || data.profilePicture || data.photo || "https://via.placeholder.com/36";
      avatar.alt = data.senderName || data.username || "User";
      avatar.addEventListener("click", () => {
        if (data.isBot) {
          showToast((data.senderName || "This chatter") + " is an AI chatter, not a real person.");
          return;
        }
        openProfilePopup({
          uid: data.senderId,
          name: data.senderName || data.username || "User",
          username: data.username || "",
          photoURL: avatar.src,
          online: onlineUsersMap.has(data.senderId)
        });
      });

      // ======================================
      // CONTENT
      // ======================================

      const content = document.createElement("div");
      content.className = "public-message-content";

      // ---- name ----
   const nameRow = document.createElement("div");
nameRow.style.display = "flex";
nameRow.style.alignItems = "center";
nameRow.style.gap = "6px";
nameRow.style.flexWrap = "wrap";

const name = document.createElement("div");
name.className = "public-message-name";
name.textContent = data.senderName || data.username || "User";
name.addEventListener("click", () => {
  avatar.dispatchEvent(new Event("click"));
});

nameRow.appendChild(name);

// AI chatter tag / Host tag
if (data.isBot) {
  const aiTag = document.createElement("span");
  aiTag.className = "ai-chatter-tag";
  aiTag.textContent = "AI";
  aiTag.title = "AI chatter";
  nameRow.appendChild(aiTag);
} else if (isOwner(data.senderId)) {
  const hostTag = document.createElement("span");
  hostTag.className = "host-tag";
  hostTag.textContent = "Host";
  nameRow.appendChild(hostTag);
}

// Title badge (set by the owner)
const titleSlot = document.createElement("span");
titleSlot.className = "fz-title-slot";
titleSlot.dataset.uid = data.senderId || "";
titleSlot.innerHTML = titleBadgeHTML(data.senderId);
nameRow.appendChild(titleSlot);

// Show muted status beside the sender's name
if (isMuted(data.senderId)) {
  const mutedStatus = document.createElement("span");
  mutedStatus.className = "message-muted-status";
  mutedStatus.innerHTML = iconLabel("volumeX", "Muted", 12);
  nameRow.appendChild(mutedStatus);
}

content.appendChild(nameRow);

      // ---- username ----
      if (data.username && data.username !== data.senderName) {
        const username = document.createElement("div");
        username.style.fontSize = "10px";
        username.style.color = "#888";
        username.style.marginBottom = "3px";
        username.textContent = "@" + data.username;
        content.appendChild(username);
      }

      // ---- replied message ----
      if (data.replyTo) {
        const repliedMessage = document.createElement("div");
        repliedMessage.className = "message-reply";

        const repliedName = document.createElement("strong");
        repliedName.textContent = data.replyTo.senderName || "User";

        const repliedText = document.createElement("span");
        repliedText.textContent = data.replyTo.text || "Image";

        repliedMessage.appendChild(repliedName);
        repliedMessage.appendChild(repliedText);
        content.appendChild(repliedMessage);
      }

      // ---- message text (with @mention highlighting) ----
      let mentionsMe = false;

      if (data.text) {
        const text = document.createElement("div");
        text.className = "public-message-text";

        const rendered = renderTextWithMentions(data.text);
        text.innerHTML = rendered.html;
        mentionsMe = rendered.mentionsMe;

        content.appendChild(text);
      }

      // ---- image message ----
      if (data.imageURL) {
        const wrapper = document.createElement("div");
        wrapper.className = "public-message-text";
        wrapper.style.padding = "4px";

        const image = document.createElement("img");
        image.src = data.imageURL;
        image.alt = "Shared image";
        image.style.maxWidth = "260px";
        image.style.maxHeight = "300px";
        image.style.width = "auto";
        image.style.height = "auto";
        image.style.display = "block";
        image.style.borderRadius = "12px";
        image.style.objectFit = "cover";
        image.style.cursor = "pointer";
        image.addEventListener("click", () => window.open(data.imageURL, "_blank"));

        wrapper.appendChild(image);
        content.appendChild(wrapper);
      }

      // ---- voice message ----
      if (data.audioURL) {
        const wrapper = document.createElement("div");
        wrapper.className = "public-message-text voice-message";

        const playBtn = document.createElement("button");
        playBtn.type = "button";
        playBtn.className = "voice-play-btn";
        playBtn.innerHTML = icon("play", 14, true);

        const wave = document.createElement("div");
        wave.className = "voice-wave";
        for (let i = 0; i < 22; i++) {
          const bar = document.createElement("span");
          const h = 6 + Math.round(Math.random() * 14);
          bar.style.height = h + "px";
          wave.appendChild(bar);
        }

        const duration = document.createElement("span");
        duration.className = "voice-duration";
        duration.textContent = formatDuration(data.audioDuration);

        const audioEl = new Audio();
        audioEl.preload = "metadata";
        audioEl.setAttribute("playsinline", "");
        audioEl.src = data.audioURL;

        playBtn.addEventListener("click", () => {
          if (activeAudioEl && activeAudioEl !== audioEl) {
            activeAudioEl.pause();
          }

          if (audioEl.paused) {
            const playPromise = audioEl.play();
            activeAudioEl = audioEl;
            playBtn.innerHTML = icon("pause", 14, true);
            wave.classList.add("playing");
            if (playPromise && typeof playPromise.catch === "function") {
              playPromise.catch((err) => {
                console.error("Voice play error:", err);
                playBtn.innerHTML = icon("play", 14, true);
                wave.classList.remove("playing");
                alert("This voice message can't be played on your device.");
              });
            }
          } else {
            audioEl.pause();
            playBtn.innerHTML = icon("play", 14, true);
            wave.classList.remove("playing");
          }
        });

        audioEl.addEventListener("ended", () => {
          playBtn.innerHTML = icon("play", 14, true);
          wave.classList.remove("playing");
        });

        wrapper.appendChild(playBtn);
        wrapper.appendChild(wave);
        wrapper.appendChild(duration);
        content.appendChild(wrapper);
      }

      if (mentionsMe) {
        message.classList.add("mentioned-me");
      }

      // ---- time ----
      const time = document.createElement("div");
      time.className = "public-message-time";

      if (data.timestamp) {
        const date = data.timestamp.toDate();
        time.textContent = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      }

      content.appendChild(time);

      // ---- reactions ----
      const reactionsBar = document.createElement("div");
      reactionsBar.className = "message-reactions";

      const reactions = data.reactions || {};
      Object.keys(reactions).forEach((emoji) => {
        const uids = reactions[emoji] || [];
        if (uids.length === 0) return;

        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "reaction-chip" + (currentUser && uids.includes(currentUser.uid) ? " mine" : "");
        chip.innerHTML = `${emoji} <span class="count">${uids.length}</span>`;
        chip.addEventListener("click", () => toggleReaction(messageId, emoji));
        reactionsBar.appendChild(chip);
      });

      const addReactionBtn = document.createElement("button");
      addReactionBtn.type = "button";
      addReactionBtn.className = "add-reaction-btn";
      addReactionBtn.innerHTML = icon("smile", 16);
      addReactionBtn.title = "React";
      addReactionBtn.addEventListener("click", () => openReactionPicker(addReactionBtn, messageId));
      reactionsBar.appendChild(addReactionBtn);

      content.appendChild(reactionsBar);

      // ---- reply button ----
      const replyBtn = document.createElement("button");
      replyBtn.type = "button";
      replyBtn.innerHTML = iconLabel("reply", "Reply", 12);
      replyBtn.style.border = "none";
      replyBtn.style.background = "transparent";
      replyBtn.style.color = "#555";
      replyBtn.style.fontSize = "10px";
      replyBtn.style.padding = "3px 8px 3px 0";
      replyBtn.style.cursor = "pointer";
      replyBtn.addEventListener("click", () => startReply(data, messageId));
      content.appendChild(replyBtn);

      // ---- report button (other people's messages) ----
      if (currentUser && data.senderId && data.senderId !== currentUser.uid && !data.isBot) {
        const reportBtn = document.createElement("button");
        reportBtn.type = "button";
        reportBtn.textContent = "Report";
        reportBtn.style.border = "none";
        reportBtn.style.background = "transparent";
        reportBtn.style.color = "#d32f2f";
        reportBtn.style.fontSize = "10px";
        reportBtn.style.padding = "3px 8px 3px 0";
        reportBtn.style.cursor = "pointer";
        reportBtn.addEventListener("click", () => {
          openReportDialog({
            fb: fzFb,
            target: {
              uid: data.senderId,
              name: data.senderName || data.username || "User"
            },
            context: "live",
            messageId: messageId,
            messageText: data.text || (data.imageURL ? "[image]" : data.audioURL ? "[voice message]" : "")
          });
        });
        content.appendChild(reportBtn);
      }

      // ---- pin button (owner/admin only) ----
      if (currentUser && isModerator(currentUser.uid)) {
        const pinBtn = document.createElement("button");
        pinBtn.type = "button";
        pinBtn.className = "pin-msg-btn";
        const isCurrentlyPinned = roomMeta.pinnedMessage && roomMeta.pinnedMessage.id === messageId;
        pinBtn.innerHTML = iconLabel("pin", isCurrentlyPinned ? "Unpin" : "Pin", 12);
        pinBtn.style.border = "none";
        pinBtn.style.fontSize = "10px";
        pinBtn.style.padding = "3px 8px";
        pinBtn.style.borderRadius = "10px";
        pinBtn.style.cursor = "pointer";
        pinBtn.style.marginRight = "4px";
        pinBtn.addEventListener("click", async () => {
          if (isCurrentlyPinned) {
            await updateDoc(metaRef, { pinnedMessage: deleteField() });
          } else {
            await pinMessage(messageId, data);
          }
        });
        content.appendChild(pinBtn);
      }

      // ---- delete button (own messages) ----
      if (currentUser && data.senderId === currentUser.uid) {
        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.textContent = "Delete";
        deleteBtn.style.border = "none";
        deleteBtn.style.background = "transparent";
        deleteBtn.style.color = "#d32f2f";
        deleteBtn.style.fontSize = "10px";
        deleteBtn.style.padding = "3px 0";
        deleteBtn.style.cursor = "pointer";

        deleteBtn.addEventListener("click", async () => {
          const confirmed = confirm("Delete this message?");
          if (!confirmed) return;

          try {
            await deleteDoc(doc(db, "liveRoom", "messages", "messages", messageId));
            console.log("Message deleted:", messageId);
          } catch (error) {
            console.error("Delete message error:", error);
            alert("Could not delete the message.");
          }
        });

        content.appendChild(deleteBtn);
      }

      message.appendChild(avatar);
      message.appendChild(content);
      messages.appendChild(message);
    });

    messages.scrollTop = messages.scrollHeight;
  },
  (error) => {
    console.error("Message loading error:", error);
  }
);


// ==========================================
// BACK BUTTON
// ==========================================

backBtn.addEventListener("click", () => {
  window.history.back();
});