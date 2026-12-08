// ======================
// FIREBASE IMPORTS
// ======================

import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import {
  getAuth,
  updatePassword,
  updateEmail,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import {
  getFirestore,
  collection,
  addDoc,
  deleteDoc,
  serverTimestamp,
  query,
  where,
  orderBy,
  onSnapshot,
  doc,
  getDoc,
  getDocs,
  updateDoc,
  increment,
  setDoc,
  arrayUnion,
  limit,
  writeBatch
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

// Ranks (shared with the live room)
import {
  awardMessagePoints,
  showRankCard
} from "./ranks.js";

// Music player (shared with the live room)
import { initMusic } from "./music.js";

// Friends Zone shared features (presence, titles, reports, banners, themes)
import {
  isOnlineNow,
  startPresence,
  watchTitles,
  titleBadgeHTML,
  decorateProfile,
  openThemePicker,
  pickMyBanner,
  loadMySidebarBanner,
  setSidebarBanner
} from "./fz-shared.js";

// Real-data checks, countries, flags, phone codes
import {
  countryLabel,
  countryIsoOf,
  countryByIso,
  genderLabel,
  fillCountrySelect,
  fillDialSelect,
  validateName,
  validateDob,
  validatePhone,
  splitStoredPhone,
  ageFromDob
} from "./fz-validate.js";

// ======================
// FIREBASE CONFIG
// ======================

const firebaseConfig = {
  apiKey: "AIzaSyAxVyuHiNb-NEeXLfMfaq0RS9ERfahORt4",
  appId: "1:1077723243409:web:f030fdcd210f0326d93030",
  authDomain: "friend-zone-chat-city.firebaseapp.com",
  projectId: "friend-zone-chat-city",
  storageBucket: "friend-zone-chat-city.firebasestorage.app",
  messagingSenderId: "1077723243409",
  measurementId: "G-3RD3QLSF3F"
};


// ======================
// INITIALIZE FIREBASE
// ======================

const app = initializeApp(firebaseConfig);

const auth = getAuth(app);

const db = getFirestore(app);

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

// Music button (right feature bar)
initMusic("musicBtn");
// ======================
// GLOBAL VARIABLES
// ======================
let typingTimeout = null;
let unreadCounts = {};
let currentUserName = "";
let selectedFriendId = "";
let selectedGroupId = "";
let currentGroupAdmin = "";
let unsubscribeMessages = null;
let unsubscribeTyping = null;
let isGroupChat = false;
let replyingTo = null;

// ======================
// SPEED HELPERS
// ======================
// localStorage is read once per render instead of once per message
const lsCache = new Map();
function lsGet(key) {
  if (!lsCache.has(key)) {
    let value = null;
    try { value = localStorage.getItem(key); } catch (e) {}
    lsCache.set(key, value);
  }
  return lsCache.get(key);
}

// chats only load the newest messages; "Load older" fetches more
const MESSAGE_PAGE_SIZE = 30;
let privateMessageLimit = MESSAGE_PAGE_SIZE;
let groupMessageLimit = MESSAGE_PAGE_SIZE;
let lastPrivateChatId = "";
let lastGroupChatId = "";

function captureChatScroll(box, key) {
  const sameChat = box.dataset.chatKey === key;
  box.dataset.chatKey = key;
  return {
    stick: !sameChat ||
      box.scrollHeight - box.scrollTop - box.clientHeight < 120,
    fromBottom: box.scrollHeight - box.scrollTop
  };
}

function restoreChatScroll(box, state) {
  box.scrollTop = state.stick
    ? box.scrollHeight
    : box.scrollHeight - state.fromBottom;
}

function addLoadOlderButton(box, loadedCount, pageLimit, onMore) {
  if (loadedCount < pageLimit) return;
  const wrap = document.createElement("div");
  wrap.style.cssText = "text-align:center;padding:8px;";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "Load older messages";
  btn.style.cssText =
    "border:none;border-radius:14px;padding:6px 14px;cursor:pointer;opacity:.85;";
  btn.addEventListener("click", onMore);
  wrap.appendChild(btn);
  box.appendChild(wrap);
}
// ======================
// VOICE RECORDING
// ======================
let mediaRecorder = null;
let audioChunks = [];
// ======================
// NOTIFICATION SOUND
// ======================
const notificationSound =
document.getElementById("notificationSound");
// ======================
// HELPER
// ======================
function getChatId(uid1, uid2) {
  return [uid1, uid2]
    .sort()
    .join("_");
}
// ======================
// ESCAPE HTML
// ======================
function escapeHTML(text) {
  if (
    text === undefined ||
    text === null
  ) {
    return "";
  }
  const div =
document.createElement("div");
  div.textContent =
    String(text);
  return div.innerHTML;}

// ==================================================
// LINKS: make typed links clickable (safe)
// ==================================================
function linkifyHTML(text) {

  const safe =
    escapeHTML(text)
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  return safe.replace(
    /\b((?:https?:\/\/|www\.)[^\s<]+)/gi,
    (match) => {

      let url = match;
      let trail = "";
      let changed = true;

      // keep sentence punctuation outside the link
      while (changed) {

        changed = false;

        const t = url.match(
          /(&quot;|&#39;|&gt;|[.,!?;:)\]}])$/
        );

        if (t) {
          trail = t[1] + trail;
          url = url.slice(0, -t[1].length);
          changed = true;
        }

      }

      if (!/^(https?:\/\/|www\.)\S+/i.test(url)) {
        return match;
      }

      const href =
        /^www\./i.test(url)
          ? "https://" + url
          : url;

      return (
        '<a href="' + href + '" target="_blank" ' +
        'rel="noopener noreferrer nofollow" ' +
        'class="chat-link">' + url + "</a>" + trail
      );

    }
  );

}

// ==================================================
// IMAGES: click any sent image to enlarge it
// ==================================================
document.addEventListener("click", (event) => {

  const target = event.target;

  if (!target || !target.closest) return;

  const img = target.closest("img");

  if (!img || img.closest("#photoViewer")) return;

  const isAvatar =
    img.matches('[class*="profile"], [class*="avatar"], .fz-icon');

  const zoomable =
    img.matches(
      ".chat-message-image, .announcement-item-image, .news-item-image, .zoomable-image"
    ) ||
    (!!img.closest(".message") && !isAvatar);

  if (!zoomable || !img.src) return;

  event.preventDefault();
  event.stopPropagation();

  openPhotoViewer(img.currentSrc || img.src);

});

document.addEventListener("keydown", (event) => {

  if (event.key !== "Escape") return;

  const viewer = document.getElementById("photoViewer");

  if (viewer && viewer.classList.contains("show")) {
    closePhoto();
  }

});

// ==================================================
// MARK PRIVATE MESSAGES AS READ
// ==================================================

async function markPrivateMessagesAsRead(friendId) {

  if (
    !auth.currentUser ||
    !friendId
  ) {
    return;
  }


  const myUid =
    auth.currentUser.uid;


  const chatId =
    getChatId(
      myUid,
      friendId
    );


  try {

    // ======================
    // MESSAGES REFERENCE
    // ======================

    const messagesRef =
      collection(
        db,
        "chats",
        chatId,
        "messages"
      );

    // ======================
    // FIND UNREAD MESSAGES
    // ======================

    const unreadQuery =
      query(
        messagesRef,

        where(
          "senderId",
          "==",
          friendId
        ),

        where(
          "read",
          "==",
          false
        )
      );


    const snapshot =
      await getDocs(
        unreadQuery
      );

// ======================
    // MARK EACH MESSAGE READ
    // ======================

    for (let i = 0; i < snapshot.docs.length; i += 400) {
      const batch = writeBatch(db);
      snapshot.docs.slice(i, i + 400).forEach((messageDoc) => {
        batch.update(messageDoc.ref, { read: true });
      });
      await batch.commit();
    }
// ======================
    // CLEAR LOCAL COUNT
    // ======================

    unreadCounts[
      friendId
    ] = 0;


    console.log(
      "Messages marked as read:",
      friendId
    );


  } catch (error) {

    console.error(
      "Mark messages as read error:",
      error
    );

  }

}



// ==================================================
// FRIENDS / OTHERS
// ==================================================

let friendsTab = "friends";

try {
  if (localStorage.getItem("friendsTab") === "others") {
    friendsTab = "others";
  }
} catch (e) {}

// =====================================================
// FRIENDSZONE: simple "Others" list + swipe-through profiles
// =====================================================
let fzNavList = [];        // people in the order shown in the Others tab
let fzShowSent = false;    // "Requests sent" group open or closed
let fzProfileNav = null;   // { list, index } while swiping through people

// letter avatar for photos that are missing or broken
function fzLetterAvatar(name) {
  const text = String(name || "?").trim();
  const letter = ((text.match(/[\p{L}\p{N}]/u) || ["?"])[0]).toUpperCase();
  const palette = ["#1a3cf2", "#0b0b0f", "#3a4a8f", "#4a4f68"];
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  const bg = palette[h % palette.length];
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
    '<rect width="100" height="100" fill="' + bg + '"/>' +
    '<text x="50" y="50" text-anchor="middle" dominant-baseline="central" ' +
    'font-family="Arial, sans-serif" font-size="46" font-weight="700" fill="#fff">' +
    letter + "</text></svg>";
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

function fzAvatarFallback(img, name) {
  if (!img) return;
  const swap = () => {
    img.onerror = null;
    img.src = fzLetterAvatar(name);
  };
  img.onerror = swap;
  if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) swap();
}

function fzNavFor(userId) {
  const index = fzNavList.findIndex((e) => e.id === userId);
  return index >= 0 ? { list: fzNavList, index } : null;
}

function fzOpenOtherProfile(userId, data) {
  openUserProfilePopover(userId, data, fzNavFor(userId));
}

// previous / next person inside the profile popover
function fzProfileStep(dir) {
  const popover = document.getElementById("userProfilePopover");
  if (!popover || !fzProfileNav) return;
  const next = fzProfileNav.index + dir;
  if (next < 0 || next >= fzProfileNav.list.length) return;
  const entry = fzProfileNav.list[next];
  popover.classList.remove("fz-slide-next", "fz-slide-prev");
  void popover.offsetWidth;
  popover.classList.add(dir > 0 ? "fz-slide-next" : "fz-slide-prev");
  openUserProfilePopover(entry.id, entry.data, {
    list: fzProfileNav.list,
    index: next
  });
}

let fzNavWired = false;
function fzSetupProfileNav(popover, nav) {
  fzProfileNav =
    nav && nav.list && nav.list.length > 1 && nav.index >= 0 ? nav : null;

  let bar = document.getElementById("fzProfileNav");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "fzProfileNav";
    bar.className = "fz-profile-nav";
    bar.innerHTML =
      '<button type="button" class="fz-nav-btn" data-dir="-1" aria-label="Previous person">‹</button>' +
      '<span class="fz-nav-count"></span>' +
      '<button type="button" class="fz-nav-btn" data-dir="1" aria-label="Next person">›</button>';
    bar.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-dir]");
      if (btn) fzProfileStep(Number(btn.dataset.dir));
    });
    popover.appendChild(bar);
  }

  if (!fzNavWired) {
    fzNavWired = true;
    let sx = 0, sy = 0, st = 0, tracking = false;
    popover.addEventListener("touchstart", (event) => {
      if (!fzProfileNav || event.touches.length !== 1) return;
      sx = event.touches[0].clientX;
      sy = event.touches[0].clientY;
      st = Date.now();
      tracking = true;
    }, { passive: true });
    popover.addEventListener("touchend", (event) => {
      if (!tracking) return;
      tracking = false;
      const t = event.changedTouches[0];
      const dx = t.clientX - sx;
      const dy = t.clientY - sy;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - st < 700) {
        fzProfileStep(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
    document.addEventListener("keydown", (event) => {
      if (!fzProfileNav || !popover.classList.contains("show")) return;
      const tag = (event.target && event.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (event.key === "ArrowRight") fzProfileStep(1);
      if (event.key === "ArrowLeft") fzProfileStep(-1);
    });
  }

  bar.style.display = fzProfileNav ? "flex" : "none";
  if (fzProfileNav) {
    bar.querySelector(".fz-nav-count").textContent =
      fzProfileNav.index + 1 + " / " + fzProfileNav.list.length;
    const [prev, next] = bar.querySelectorAll(".fz-nav-btn");
    prev.disabled = fzProfileNav.index <= 0;
    next.disabled = fzProfileNav.index >= fzProfileNav.list.length - 1;
  }
}

let friendsSearchTerm = "";
let usersCache = [];
let myFriendIds = new Set();
let mySentRequestIds = new Set();
let myIncomingRequestIds = new Set();
let friendsLoadError = "";
let friendsSetReady = false;
let friendshipUnsubs = [];

// "Others" are loaded on demand (one small page + server search)
let othersLoaded = false;
let othersHasMore = false;
let othersLoading = false;
let othersSearchTimer = null;
const OTHERS_PAGE = 60;

function relationshipIds() {
  return new Set([
    ...myFriendIds,
    ...mySentRequestIds,
    ...myIncomingRequestIds
  ]);
}

// load only the users we need (friends + pending requests)
async function ensureUsersInCache(ids) {

  if (!auth.currentUser) return false;

  const myUid = auth.currentUser.uid;
  const have = new Set(usersCache.map((entry) => entry.id));

  const missing = [...ids].filter(
    (id) => id && id !== myUid && !have.has(id)
  );

  if (!missing.length) return false;

  const snaps = await Promise.all(
    missing.map((id) =>
      getDoc(doc(db, "users", id)).catch(() => null)
    )
  );

  let added = false;

  const nowHave = new Set(usersCache.map((entry) => entry.id));
  snaps.forEach((snap) => {
    if (snap && snap.exists() && !nowHave.has(snap.id)) {
      nowHave.add(snap.id);
      usersCache.push({ id: snap.id, data: snap.data() });
      added = true;
    }
  });

  return added;

}

// friends only, shaped like a Firestore snapshot's docs (id + data())
async function getFriendUserDocs() {

  await ensureUsersInCache(relationshipIds());

  return usersCache
    .filter((entry) => myFriendIds.has(entry.id))
    .map((entry) => ({ id: entry.id, data: () => entry.data }));

}

function mergeUsersIntoCache(docs) {

  if (!auth.currentUser) return;

  const myUid = auth.currentUser.uid;
  const have = new Set(usersCache.map((entry) => entry.id));

  docs.forEach((userDoc) => {
    if (userDoc.id === myUid || have.has(userDoc.id)) return;
    have.add(userDoc.id);
    usersCache.push({ id: userDoc.id, data: userDoc.data() });
  });

}

async function loadOthers() {

  if (othersLoaded || othersLoading || !auth.currentUser) return;

  othersLoading = true;

  try {

    const snap = await getDocs(
      query(collection(db, "users"), limit(OTHERS_PAGE))
    );

    mergeUsersIntoCache(snap.docs);
    othersHasMore = snap.size >= OTHERS_PAGE;
    othersLoaded = true;

  } catch (error) {

    console.warn("Could not load other users:", error);

  } finally {

    othersLoading = false;

  }

  renderFriendsList();

}

// finds people beyond the first page when you type in the search box
async function searchOthersOnServer(term) {

  const t = String(term || "").trim();

  if (t.length < 2 || !auth.currentUser) return;

  const cap = t.charAt(0).toUpperCase() + t.slice(1);

  const specs = [
    ["username", t.toLowerCase()],
    ["name", t],
    ["name", cap]
  ].filter((spec, i, all) =>
    all.findIndex((o) => o[0] === spec[0] && o[1] === spec[1]) === i
  );

  const results = await Promise.all(
    specs.map(([field, value]) =>
      getDocs(
        query(
          collection(db, "users"),
          where(field, ">=", value),
          where(field, "<=", value + "\uf8ff"),
          limit(20)
        )
      ).catch(() => null)
    )
  );

  results.forEach((snap) => {
    if (snap) mergeUsersIntoCache(snap.docs);
  });

  renderFriendsList();

}


// ======================
// SPLIT USERS INTO TABS
// ======================

function getFriendBuckets() {

  const friends = [];
  const others = [];

  usersCache.forEach((entry) => {

    if (myFriendIds.has(entry.id)) {
      friends.push(entry);
    } else {
      // everyone who is not a friend yet (including pending requests)
      others.push(entry);
    }

  });

  return { friends, others };

}


// ======================
// TAB COUNTS + UNREAD DOTS
// ======================

function updateFriendsTabInfo() {

  const { friends, others } = getFriendBuckets();

  const unreadSum = (list) =>
    list.reduce(
      (total, entry) =>
        total + (unreadCounts[entry.id] || 0),
      0
    );

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };

  const setDot = (id, value) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = value > 99 ? "99+" : value;
    el.classList.toggle("show", value > 0);
  };

  setText("friendsTabFriendsCount", friends.length);
  setText(
    "friendsTabOthersCount",
    othersLoaded
      ? others.length + (othersHasMore ? "+" : "")
      : (others.length || "")
  );
  setDot("friendsTabFriendsUnread", unreadSum(friends));
  setDot("friendsTabOthersUnread", unreadSum(others));

}


// ======================
// EMPTY / MESSAGE BOX
// ======================

function makeFriendsEmpty(text, actionLabel, actionFn) {

  const box = document.createElement("div");
  box.className = "friends-empty";

  const p = document.createElement("div");
  p.textContent = text;
  box.appendChild(p);

  if (actionLabel && actionFn) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "friend-quick-btn";
    btn.style.marginTop = "10px";
    btn.textContent = actionLabel;
    btn.addEventListener("click", actionFn);
    box.appendChild(btn);
  }

  return box;

}


// ======================
// BUILD ONE ROW
// ======================

function buildFriendRow(entry) {

  const userId = entry.id;
  const friend = entry.data;
  const isOthers = friendsTab === "others";
  const requestedMe = myIncomingRequestIds.has(userId);
  const unread = unreadCounts[userId] || 0;

  const div = document.createElement("div");
  div.className = "friend";
  div.dataset.friendId = userId;

  if (selectedFriendId === userId) {
    div.classList.add("active");
  }

  div.innerHTML = `

    <img
      class="friend-profile-picture"
      src="${friend.photoURL || "images/default-profile.png"}"
      alt="Profile"
    >

    <span style="flex:1;">

      ${escapeHTML(friend.name || friend.email || "User")}

      ${isOnlineNow(friend) ? " 🟢" : " ⚫"}

      ${
        isOthers && mySentRequestIds.has(userId)
          ? `<small style="display:block;opacity:.75;font-size:11px;">request sent • waiting for them</small>`
          : isOthers && requestedMe
            ? `<small style="display:block;opacity:.75;font-size:11px;">wants to be your friend</small>`
            : ""
      }

    </span>

    ${
      unread > 0
        ? `<span
            class="unread-message-badge"
            style="
              background:red;
              color:white;
              border-radius:50%;
              min-width:22px;
              height:22px;
              display:flex;
              align-items:center;
              justify-content:center;
              font-size:12px;
              font-weight:bold;
              margin-left:8px;
            "
          >${unread}</span>`
        : ""
    }

  `;


  // ======================
  // PROFILE PICTURE → POPOVER
  // ======================

  div.querySelectorAll("img").forEach((img) => {
    img.loading = "lazy";
    img.decoding = "async";
    fzAvatarFallback(img, friend.name || friend.email);
  });

  const profilePicture =
    div.querySelector(".friend-profile-picture");

  if (profilePicture) {
    profilePicture.addEventListener("click", (event) => {
      event.stopPropagation();
      openUserProfilePopover(userId, friend, isOthers ? fzNavFor(userId) : null);
    });
  }


  // ======================
  // OTHERS TAB: a simple row - tap it to see the person's profile
  // ======================

  if (isOthers) {
    div.classList.add("fz-other-row");
    if (mySentRequestIds.has(userId)) div.classList.add("fz-row-sent");
    if (requestedMe) div.classList.add("fz-row-wants");
    const arrow = document.createElement("i");
    arrow.className = "fz-row-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "›";
    div.appendChild(arrow);
  }


  // ======================
  // OPEN CHAT
  // ======================

  div.addEventListener("click", async () => {

    if (isOthers) {
      fzOpenOtherProfile(userId, friend);
      return;
    }

    selectedFriendId = userId;
    window.selectedFriendId = selectedFriendId;
    selectedGroupId = "";
    isGroupChat = false;

    await markPrivateMessagesAsRead(userId);

    const badge = div.querySelector(".unread-message-badge");
    if (badge) badge.remove();

    unreadCounts[userId] = 0;
    updateFriendsTabInfo();

    document.querySelectorAll(".friend").forEach((item) => {
      item.classList.remove("active");
    });

    div.classList.add("active");

    const title = document.querySelector(".header h3");

    if (title) {
      title.textContent =
        friend.name || friend.email || "Friend";
    }

    loadMessages();

  });

  return div;

}


// ======================
// RENDER THE LIST
// ======================

function renderFriendsList() {

  const list = document.getElementById("friendsList");

  if (!list || !auth.currentUser) {
    return;
  }

  updateFriendsTabInfo();

  document.querySelectorAll(".friends-tab").forEach((btn) => {
    const on = btn.dataset.tab === friendsTab;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", on ? "true" : "false");
  });

  list.innerHTML = "";

  if (friendsLoadError) {
    list.appendChild(makeFriendsEmpty(friendsLoadError));
    return;
  }

  const buckets = getFriendBuckets();
  const term = friendsSearchTerm.trim().toLowerCase();

  let users =
    friendsTab === "others"
      ? buckets.others
      : buckets.friends;

  if (term) {
    users = users.filter((entry) =>
      [entry.data.name, entry.data.username, entry.data.email]
        .some((v) => String(v || "").toLowerCase().includes(term))
    );
  }

  // online first, then A → Z
  users = users.slice().sort((a, b) => {

    if (isOnlineNow(a.data) !== isOnlineNow(b.data)) {
      return isOnlineNow(a.data) ? -1 : 1;
    }

    return String(a.data.name || a.data.email || "")
      .localeCompare(String(b.data.name || b.data.email || ""));

  });

  if (!users.length) {

    if (term) {
      list.appendChild(makeFriendsEmpty("No one matches your search."));
    } else if (friendsTab === "others") {
      list.appendChild(makeFriendsEmpty("No new people to add right now."));
    } else {
      list.appendChild(
        makeFriendsEmpty(
          "You have no friends yet.",
          "Find people",
          () => setFriendsTab("others")
        )
      );
    }

    return;

  }

  if (friendsTab === "others") {
    const incoming = [];
    const fresh = [];
    const sent = [];
    users.forEach((entry) => {
      if (myIncomingRequestIds.has(entry.id)) incoming.push(entry);
      else if (mySentRequestIds.has(entry.id)) sent.push(entry);
      else fresh.push(entry);
    });
    fzNavList = [...incoming, ...fresh, ...sent];

    if (incoming.length) {
      const label = document.createElement("div");
      label.className = "fz-list-label";
      label.textContent = "Wants to be your friend (" + incoming.length + ")";
      list.appendChild(label);
      incoming.forEach((entry) => list.appendChild(buildFriendRow(entry)));
    }
    if (incoming.length && fresh.length) {
      const label = document.createElement("div");
      label.className = "fz-list-label";
      label.textContent = "People you may know";
      list.appendChild(label);
    }
    fresh.forEach((entry) => list.appendChild(buildFriendRow(entry)));

    if (sent.length) {
      const open = fzShowSent || !!term;
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "fz-sent-toggle";
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.innerHTML =
        "<span>Requests sent (" + sent.length + ")</span><b>" + (open ? "▴" : "▾") + "</b>";
      toggle.addEventListener("click", () => {
        fzShowSent = !fzShowSent;
        renderFriendsList();
      });
      list.appendChild(toggle);
      if (open) sent.forEach((entry) => list.appendChild(buildFriendRow(entry)));
    }
    return;
  }

  fzNavList = [];
  users.forEach((entry) => {
    list.appendChild(buildFriendRow(entry));
  });

}


// ======================
// TAB SWITCHING + SEARCH
// ======================

function setFriendsTab(tab) {

  friendsTab = tab === "others" ? "others" : "friends";

  try {
    localStorage.setItem("friendsTab", friendsTab);
  } catch (e) {}

  renderFriendsList();

  if (friendsTab === "others") loadOthers();

}

document.querySelectorAll(".friends-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    setFriendsTab(btn.dataset.tab);
  });
});

const friendsSearchInput =
  document.getElementById("friendsSearch");

if (friendsSearchInput) {
  friendsSearchInput.addEventListener("input", () => {
    friendsSearchTerm = friendsSearchInput.value;
    renderFriendsList();

    if (friendsTab === "others") {
      clearTimeout(othersSearchTimer);
      othersSearchTimer = setTimeout(() => {
        searchOthersOnServer(friendsSearchTerm);
      }, 350);
    }
  });
}


// ======================
// POPOVER BUTTON STATE
// ======================

function applyPopoverFriendState(userId) {

  const addBtn = document.getElementById("addFriendBtn");
  const removeBtn = document.getElementById("removeFriendBtn");

  if (!addBtn) return;

  const show = (el, on) => {
    if (el) el.style.display = on ? "" : "none";
  };

  const me = auth.currentUser;

  if (!me || !userId || userId === me.uid) {
    show(addBtn, false);
    show(removeBtn, false);
    return;
  }

  if (myFriendIds.has(userId)) {

    show(addBtn, false);
    show(removeBtn, true);

    if (removeBtn) {
      removeBtn.disabled = false;
      removeBtn.textContent = "Remove Friend";
    }

    return;

  }

  show(removeBtn, false);
  show(addBtn, true);

  if (mySentRequestIds.has(userId)) {
    addBtn.textContent = "⏳ Request Sent";
    addBtn.disabled = true;
  } else if (myIncomingRequestIds.has(userId)) {
    addBtn.textContent = "✔ Accept Request";
    addBtn.disabled = false;
  } else {
    addBtn.textContent = "Add Friend";
    addBtn.disabled = false;
  }

}

// called when the popover opens: show cached state instantly,
// then double-check with the database
async function refreshPopoverFriendButtons(userId) {

  applyPopoverFriendState(userId);

  const me = auth.currentUser;

  if (!me || !userId || userId === me.uid) return;

  try {

    const [friendSnap, sentSnap, incomingSnap] =
      await Promise.all([
        getDoc(doc(db, "users", me.uid, "friends", userId)),
        getDoc(doc(db, "friendRequests", me.uid + "_" + userId)),
        getDoc(doc(db, "friendRequests", userId + "_" + me.uid))
          .catch(() => null)
      ]);

    const isFriend = friendSnap.exists();

    const sentPending =
      sentSnap.exists() &&
      sentSnap.data().status === "pending";

    const incomingPending =
      !!incomingSnap &&
      incomingSnap.exists() &&
      incomingSnap.data().status === "pending";

    const changed =
      isFriend !== myFriendIds.has(userId) ||
      sentPending !== mySentRequestIds.has(userId) ||
      incomingPending !== myIncomingRequestIds.has(userId);

    if (isFriend) myFriendIds.add(userId);
    else myFriendIds.delete(userId);

    if (sentPending) mySentRequestIds.add(userId);
    else mySentRequestIds.delete(userId);

    if (incomingPending) myIncomingRequestIds.add(userId);
    else myIncomingRequestIds.delete(userId);

    if (changed) {
      onRelationshipsChanged();
    } else if (window.selectedProfileUserId === userId) {
      applyPopoverFriendState(userId);
    }

  } catch (error) {
    console.warn("Popover friend check failed:", error);
  }

}

function onRelationshipsChanged() {

  renderFriendsList();
  updateOwnFriendCountUI();

  if (auth.currentUser && friendsSetReady) {

    // only watch unread messages for friends / people who wrote to me
    syncUnreadListeners();

    // make sure everyone involved is loaded (without loading everybody)
    ensureUsersInCache(relationshipIds())
      .then((added) => { if (added) renderFriendsList(); })
      .catch(() => {});

  }

  const popover =
    document.getElementById("userProfilePopover");

  if (
    popover &&
    popover.classList.contains("show") &&
    window.selectedProfileUserId
  ) {
    applyPopoverFriendState(window.selectedProfileUserId);
  }

}


// ======================
// SEND REQUEST (shared by popover + quick add)
// returns: "sent" | "accepted" | "pending" | "failed"
// ======================

async function sendFriendRequestTo(targetUserId) {

  const me = auth.currentUser;

  if (!me) {
    alert("Please log in first.");
    return "failed";
  }

  if (!targetUserId) {
    alert("User not found.");
    return "failed";
  }

  if (targetUserId === me.uid) {
    alert("You cannot add yourself.");
    return "failed";
  }

  if (myFriendIds.has(targetUserId)) {
    alert("You are already friends.");
    return "failed";
  }

  try {

    const requestRef =
      doc(db, "friendRequests", me.uid + "_" + targetUserId);

    const reverseId = targetUserId + "_" + me.uid;

    const [mySnap, theirSnap] = await Promise.all([
      getDoc(requestRef),
      getDoc(doc(db, "friendRequests", reverseId))
        .catch(() => null)
    ]);

    // they already asked me → just accept it
    if (
      theirSnap &&
      theirSnap.exists() &&
      theirSnap.data().status === "pending"
    ) {

      const ok =
        await acceptFriendRequest(
          reverseId,
          theirSnap.data()
        );

      return ok ? "accepted" : "failed";

    }

    // I already asked
    if (
      mySnap.exists() &&
      mySnap.data().status === "pending"
    ) {

      mySentRequestIds.add(targetUserId);
      onRelationshipsChanged();

      alert("Friend request already sent.");

      return "pending";

    }

    // new request (also replaces an old accepted/stale one)
    await setDoc(requestRef, {
      senderId: me.uid,
      receiverId: targetUserId,
      status: "pending",
      timestamp: serverTimestamp()
    });

    mySentRequestIds.add(targetUserId);
    onRelationshipsChanged();

    fzLogActivity(targetUserId, "friend_request");
    return "sent";

  } catch (error) {

    console.error("Friend request error:", error);

    alert(
      "Could not send friend request: " +
      error.message
    );

    return "failed";

  }

}


// ======================
// REMOVE FRIEND
// ======================

async function removeFriend(targetUserId, displayName) {

  const me = auth.currentUser;

  if (!me || !targetUserId) return false;

  if (
    !confirm(
      "Remove " +
      (displayName || "this user") +
      " from your friends?"
    )
  ) {
    return false;
  }

  try {

    // 1) delete both friend links
    const links = await Promise.allSettled([
      deleteDoc(doc(db, "users", me.uid, "friends", targetUserId)),
      deleteDoc(doc(db, "users", targetUserId, "friends", me.uid))
    ]);

    if (links[0].status === "rejected") {
      throw links[0].reason;
    }

    // 2) lower friend counts (only where the link was deleted)
    const counts = [
      updateDoc(doc(db, "users", me.uid), {
        friendsCount: increment(-1)
      })
    ];

    if (links[1].status === "fulfilled") {
      counts.push(
        updateDoc(doc(db, "users", targetUserId), {
          friendsCount: increment(-1)
        })
      );
    } else {
      console.warn("Could not remove their side of the link:", links[1].reason);
    }

    // 3) delete old requests so you can add each other again later
    const cleanup = await Promise.allSettled([
      ...counts,
      deleteDoc(doc(db, "friendRequests", me.uid + "_" + targetUserId)),
      deleteDoc(doc(db, "friendRequests", targetUserId + "_" + me.uid))
    ]);

    cleanup.forEach((r) => {
      if (r.status === "rejected") {
        console.warn("Remove friend cleanup step failed:", r.reason);
      }
    });

    myFriendIds.delete(targetUserId);
    mySentRequestIds.delete(targetUserId);
    myIncomingRequestIds.delete(targetUserId);

    const popover =
      document.getElementById("userProfilePopover");

    if (popover) popover.classList.remove("show");

    onRelationshipsChanged();

    return true;

  } catch (error) {

    console.error("Remove friend error:", error);

    alert(
      "Could not remove friend: " +
      error.message
    );

    return false;

  }

}


// ======================
// LIVE UPDATES
// (friend accepted you, request arrived, etc.)
// ======================

function stopFriendshipListeners() {

  friendshipUnsubs.forEach((unsub) => {
    if (typeof unsub === "function") unsub();
  });

  friendshipUnsubs = [];

}

function startFriendshipListeners() {

  stopFriendshipListeners();

  if (!auth.currentUser) return;

  const myUid = auth.currentUser.uid;

  friendshipUnsubs.push(
    onSnapshot(
      collection(db, "users", myUid, "friends"),
      (snap) => {
        myFriendIds = new Set(snap.docs.map((d) => d.id));
        friendsSetReady = true;
        onRelationshipsChanged();
      },
      (error) => console.error("Friends listener error:", error)
    )
  );

  friendshipUnsubs.push(
    onSnapshot(
      query(
        collection(db, "friendRequests"),
        where("senderId", "==", myUid),
        where("status", "==", "pending")
      ),
      (snap) => {
        mySentRequestIds = new Set(
          snap.docs.map((d) => d.data().receiverId)
        );
        onRelationshipsChanged();
      },
      (error) => console.warn("Sent requests listener error:", error)
    )
  );

  friendshipUnsubs.push(
    onSnapshot(
      query(
        collection(db, "friendRequests"),
        where("receiverId", "==", myUid),
        where("status", "==", "pending")
      ),
      (snap) => {
        myIncomingRequestIds = new Set(
          snap.docs.map((d) => d.data().senderId)
        );
        onRelationshipsChanged();
      },
      (error) => console.warn("Incoming requests listener error:", error)
    )
  );

}


// ======================
// FIRST LOAD OF RELATIONSHIPS
// ======================

async function fetchRelationships() {

  const myUid = auth.currentUser.uid;

  // my friends
  try {

    const friendsSnap =
      await getDocs(collection(db, "users", myUid, "friends"));

    myFriendIds = new Set(friendsSnap.docs.map((d) => d.id));
    friendsSetReady = true;

  } catch (error) {

    console.error("Could not read friends list:", error);

    myFriendIds = new Set();

    friendsLoadError =
      "Could not load your friends (permission error — check the console).";

  }

  // requests I sent
  try {

    const sentSnap = await getDocs(
      query(
        collection(db, "friendRequests"),
        where("senderId", "==", myUid),
        where("status", "==", "pending")
      )
    );

    mySentRequestIds = new Set(
      sentSnap.docs.map((d) => d.data().receiverId)
    );

  } catch (error) {

    // fallback: check each person one by one
    console.warn("Sent-requests query blocked, using fallback:", error);

    const candidates = usersCache.filter(
      (entry) => !myFriendIds.has(entry.id)
    );

    const snaps = await Promise.all(
      candidates.map((entry) =>
        getDoc(doc(db, "friendRequests", myUid + "_" + entry.id))
          .catch(() => null)
      )
    );

    mySentRequestIds = new Set();

    snaps.forEach((snap, i) => {
      if (snap && snap.exists() && snap.data().status === "pending") {
        mySentRequestIds.add(candidates[i].id);
      }
    });

  }

  // requests sent to me
  try {

    const incomingSnap = await getDocs(
      query(
        collection(db, "friendRequests"),
        where("receiverId", "==", myUid),
        where("status", "==", "pending")
      )
    );

    myIncomingRequestIds = new Set(
      incomingSnap.docs.map((d) => d.data().senderId)
    );

  } catch (error) {

    console.warn("Incoming requests query failed:", error);

    myIncomingRequestIds = new Set();

  }

}


// ==================================================
// LOAD FRIENDS
// ==================================================

async function loadFriends() {

  const list = document.getElementById("friendsList");

  if (!list || !auth.currentUser) {
    return;
  }

  const myUid = auth.currentUser.uid;

  list.innerHTML = "";
  list.appendChild(makeFriendsEmpty("Loading..."));

  try {

    usersCache = [];
    othersLoaded = false;
    othersHasMore = false;

    friendsLoadError = "";

    await fetchRelationships();

    // only friends + pending requests are downloaded here
    await ensureUsersInCache(relationshipIds());

    renderFriendsList();

    // the rest of the people load only when "Others" is opened
    if (friendsTab === "others") loadOthers();

    startFriendshipListeners();

  } catch (error) {

    console.error("Load friends error:", error);

    friendsLoadError = "Could not load users. Please refresh.";

    renderFriendsList();

  }

}



// ==================================================
// REAL FRIENDS COUNT
// ==================================================

async function getRealFriendsCount(uid, fallback) {

  try {

    if (
      auth.currentUser &&
      uid === auth.currentUser.uid &&
      friendsSetReady
    ) {
      return myFriendIds.size;
    }

    const snap =
      await getDocs(collection(db, "users", uid, "friends"));

    return snap.size;

  } catch (error) {

    console.warn("Could not count friends:", error);

    return fallback || 0;

  }

}

function updateOwnFriendCountUI() {

  if (!friendsSetReady) return;

  ["myProfileFriends", "accountInfoFriends"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = myFriendIds.size;
  });

}


// ==================================================
// PROFILE POPOVER: "SETTINGS" + "MESSAGE" BUTTONS
// ==================================================

const profileSettingsBtnEl =
  document.getElementById("profileSettingsBtn");

if (profileSettingsBtnEl) {

  profileSettingsBtnEl.addEventListener("click", () => {

    const settings = document.getElementById("settingsPopover");

    if (!settings) return;

    const profile = document.querySelector(".profile-popover.show");

    if (profile) profile.classList.remove("show");

    settings.classList.add("show");

  });

}

const messageUserBtnEl =
  document.getElementById("messageUserBtn");

if (messageUserBtnEl) {

  messageUserBtnEl.addEventListener("click", async () => {

    if (!auth.currentUser) {
      alert("Please log in first.");
      return;
    }

    const uid = window.selectedProfileUserId;
    const data = window.selectedProfileUserData || {};

    if (!uid || uid === auth.currentUser.uid) return;

    selectedFriendId = uid;
    window.selectedFriendId = uid;
    selectedGroupId = "";
    isGroupChat = false;

    try {
      await markPrivateMessagesAsRead(uid);
    } catch (error) {
      console.warn("Could not mark messages as read:", error);
    }

    unreadCounts[uid] = 0;

    const title = document.querySelector(".header h3");

    if (title) {
      title.textContent = data.name || data.email || "Chat";
    }

    const popover = document.getElementById("userProfilePopover");

    if (popover) popover.classList.remove("show");

    renderFriendsList();
    loadMessages();

  });

}


// ==================================================
// PRIVACY PANELS: LAST SEEN, CALL PRIVACY, REPORTED USERS
// ==================================================

function buildPrivacyPanel(titleText, subtitleText) {

  const old = document.getElementById("privacyChoicePanel");

  if (old) old.remove();

  const dark = document.body.classList.contains("dark-mode");

  const overlay = document.createElement("div");
  overlay.id = "privacyChoicePanel";
  overlay.style.cssText =
    "position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;" +
    "align-items:center;justify-content:center;z-index:2147483000;padding:16px;";

  const box = document.createElement("div");
  box.style.cssText =
    "width:100%;max-width:340px;max-height:80vh;overflow-y:auto;" +
    "border-radius:18px;padding:20px;text-align:center;" +
    "box-shadow:0 8px 35px rgba(0,0,0,.35);" +
    "background:" + (dark ? "#1e1e1e" : "#ffffff") + ";" +
    "color:" + (dark ? "#f5f5f5" : "#222222") + ";";

  const h = document.createElement("h3");
  h.textContent = titleText;
  h.style.margin = "0 0 4px";

  const p = document.createElement("p");
  p.textContent = subtitleText;
  p.style.cssText = "margin:0 0 14px;font-size:13px;opacity:.75;";

  const body = document.createElement("div");

  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "Close";
  close.style.cssText =
    "margin-top:14px;width:100%;padding:10px;border:none;border-radius:12px;" +
    "cursor:pointer;font-weight:700;background:rgba(128,128,128,.2);color:inherit;";

  const closePanel = () => overlay.remove();

  close.addEventListener("click", closePanel);

  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) closePanel();
  });

  box.append(h, p, body, close);
  overlay.appendChild(box);
  document.body.appendChild(overlay);

  return body;

}

async function openPrivacyChoicePanel(titleText, subtitleText, field, labels) {

  if (!auth.currentUser) {
    alert("Please log in first.");
    return;
  }

  const body = buildPrivacyPanel(titleText, subtitleText);

  const myRef = doc(db, "users", auth.currentUser.uid);

  let current = "everyone";

  try {
    const snap = await getDoc(myRef);
    if (snap.exists() && snap.data()[field]) {
      current = snap.data()[field];
    }
  } catch (error) {
    console.warn("Could not read privacy setting:", error);
  }

  const buttons = {};

  const paint = () => {
    Object.keys(buttons).forEach((key) => {
      const on = key === current;
      buttons[key].style.background =
        on ? "linear-gradient(135deg,#00eaff,#7b61ff)" : "rgba(128,128,128,.15)";
      buttons[key].style.color = on ? "#001218" : "inherit";
      buttons[key].textContent = (on ? "✓ " : "") + labels[key];
    });
  };

  Object.keys(labels).forEach((key) => {

    const btn = document.createElement("button");
    btn.type = "button";
    btn.style.cssText =
      "display:block;width:100%;margin:6px 0;padding:12px;border:none;" +
      "border-radius:12px;cursor:pointer;font-weight:700;font-size:14px;";

    btn.addEventListener("click", async () => {

      const previous = current;
      current = key;
      paint();

      try {
        await updateDoc(myRef, { [field]: key });
      } catch (error) {
        console.error("Could not save privacy setting:", error);
        current = previous;
        paint();
        alert("Could not save: " + error.message);
      }

    });

    buttons[key] = btn;
    body.appendChild(btn);

  });

  paint();

}

const lastSeenPrivacyBtnEl =
  document.getElementById("lastSeenPrivacyBtn");

if (lastSeenPrivacyBtnEl) {
  lastSeenPrivacyBtnEl.addEventListener("click", () => {
    openPrivacyChoicePanel(
      "Last Seen",
      "Who can see when you were last active",
      "lastSeenPrivacy",
      { everyone: "Everyone", friends: "My friends only", nobody: "Nobody" }
    );
  });
}

const callPrivacyBtnEl =
  document.getElementById("callPrivacyBtn");

if (callPrivacyBtnEl) {
  callPrivacyBtnEl.addEventListener("click", () => {
    openPrivacyChoicePanel(
      "Call Privacy",
      "Who can call you",
      "callPrivacy",
      { everyone: "Everyone", friends: "My friends only", nobody: "Nobody" }
    );
  });
}

const reportedUsersBtnEl =
  document.getElementById("reportedUsersBtn");

if (reportedUsersBtnEl) {

  reportedUsersBtnEl.addEventListener("click", async () => {

    if (!auth.currentUser) {
      alert("Please log in first.");
      return;
    }

    const body = buildPrivacyPanel(
      "Reported Users",
      "People you have reported"
    );

    body.textContent = "Loading...";

    try {

      const snap = await getDocs(
        query(
          collection(db, "reports"),
          where("reporterId", "==", auth.currentUser.uid)
        )
      );

      body.textContent = "";

      if (snap.empty) {
        body.textContent = "You haven't reported anyone.";
        body.style.opacity = ".75";
        return;
      }

      snap.forEach((reportDoc) => {

        const report = reportDoc.data();

        const row = document.createElement("div");
        row.style.cssText =
          "text-align:left;padding:10px;margin:6px 0;border-radius:12px;" +
          "background:rgba(128,128,128,.15);";

        const name = document.createElement("strong");
        name.textContent =
          report.reportedName || report.reportedUserId || "User";

        const reason = document.createElement("div");
        reason.style.cssText = "font-size:12px;opacity:.75;margin-top:2px;";
        reason.textContent = report.reason || "";

        row.append(name, reason);
        body.appendChild(row);

      });

    } catch (error) {

      console.error("Reported users error:", error);
      body.textContent = "Could not load reported users.";

    }

  });

}



// ==================================================
// UNREAD PRIVATE MESSAGE LISTENER
// ==================================================

let unreadMessageListeners =
  {};



let unreadListenersUid = "";

function startUnreadMessageListeners() {
  syncUnreadListeners();
}

function applyUnreadBadge(friendId) {

  updateFriendsTabInfo();

  const friendRow =
    document.querySelector(
      `.friend[data-friend-id="${friendId}"]`
    );

  if (!friendRow) return;

  let unreadBadge =
    friendRow.querySelector(".unread-message-badge");

  const count = unreadCounts[friendId] || 0;

  if (count > 0) {

    if (!unreadBadge) {

      unreadBadge = document.createElement("span");
      unreadBadge.className = "unread-message-badge";
      unreadBadge.style.cssText = `
        background:red;
        color:white;
        border-radius:50%;
        min-width:22px;
        height:22px;
        display:flex;
        align-items:center;
        justify-content:center;
        font-size:12px;
        font-weight:bold;
        margin-left:8px;
      `;

      friendRow.appendChild(unreadBadge);

    }

    unreadBadge.textContent = count;

  } else if (unreadBadge) {

    unreadBadge.remove();

  }

}

// Keeps ONE unread listener per friend / incoming request
// (before: one per user on the whole site).
function syncUnreadListeners() {

  if (!auth.currentUser) return;

  const myUid = auth.currentUser.uid;

  // a different account logged in: drop everything first
  if (unreadListenersUid !== myUid) {

    Object.values(unreadMessageListeners).forEach((unsubscribe) => {
      if (typeof unsubscribe === "function") unsubscribe();
    });

    unreadMessageListeners = {};
    unreadCounts = {};
    unreadListenersUid = myUid;

  }

  const wanted = new Set([
    ...myFriendIds,
    ...myIncomingRequestIds
  ]);

  wanted.delete(myUid);

  // stop listeners for people who are no longer relevant
  Object.keys(unreadMessageListeners).forEach((friendId) => {

    if (wanted.has(friendId)) return;

    const unsubscribe = unreadMessageListeners[friendId];

    if (typeof unsubscribe === "function") unsubscribe();

    delete unreadMessageListeners[friendId];
    delete unreadCounts[friendId];

  });

  // start listeners for new ones
  wanted.forEach((friendId) => {

    if (unreadMessageListeners[friendId]) return;

    const unreadQuery =
      query(
        collection(db, "chats", getChatId(myUid, friendId), "messages"),
        where("senderId", "==", friendId),
        where("read", "==", false)
      );

    unreadMessageListeners[friendId] =
      onSnapshot(
        unreadQuery,
        (messagesSnapshot) => {

          unreadCounts[friendId] =
            selectedFriendId === friendId
              ? 0
              : messagesSnapshot.size;

          applyUnreadBadge(friendId);

        },
        (error) => {
          console.error("Unread listener error:", error);
        }
      );

  });

}


// ======================
// OPEN USER PROFILE POPOVER
// ======================

function openUserProfilePopover(
  userId,
  userData,
  nav
) {

  const popover =
    document.getElementById(
      "userProfilePopover"
    );

  if (!popover) {
    console.error(
      "User profile popover not found."
    );
    return;
  }


  // ======================
  // GET ELEMENTS
  // ======================

  const photo =
    document.getElementById(
      "userPopoverPhoto"
    );

  const name =
    document.getElementById(
      "userPopoverName"
    );

  const email =
    document.getElementById(
      "userPopoverEmail"
    );

  const status =
    document.getElementById(
      "userPopoverStatus"
    );

  const age =
    document.getElementById(
      "userPopoverAge"
    );

  const nationality =
    document.getElementById(
      "userPopoverNationality"
    );

  const friends =
    document.getElementById(
      "userPopoverFriends"
    );

  const likes =
    document.getElementById(
      "userPopoverLikes"
    );


  // ======================
  // PROFILE PHOTO
  // ======================

  if (photo) {

    photo.src =
      userData.photoURL ||
      "images/default-profile.png";
    fzAvatarFallback(photo, userData.name || userData.email);

  }


  // ======================
  // NAME
  // ======================

  if (name) {

    name.textContent =
      userData.name ||
      userData.email ||
      "User";

  }


  // ======================
  // EMAIL
  // ======================

  if (email) {

    email.textContent =
      userData.email ||
      "";

  }


  // ======================
  // ONLINE STATUS
  // ======================

  if (status) {

    if (isOnlineNow(userData)) {

      status.textContent =
        "🟢 Online";

    } else {

      status.textContent =
        "⚫ Offline";

    }

  }


  // ======================
  // CALCULATE AGE
  // ======================

  let calculatedAge =
    "—";


  if (userData.dob) {

    const birthDate =
      new Date(
        userData.dob
      );

    const today =
      new Date();


    calculatedAge =
      today.getFullYear() -
      birthDate.getFullYear();


    const monthDifference =
      today.getMonth() -
      birthDate.getMonth();


    if (
      monthDifference < 0 ||
      (
        monthDifference === 0 &&
        today.getDate() <
        birthDate.getDate()
      )
    ) {

      calculatedAge--;

    }

  }


  if (age) {

    age.textContent =
      "Age: " +
      calculatedAge;

  }


  // ======================
  // NATIONALITY
  // ======================

  if (nationality) {
    nationality.textContent =
      "Country: " + (countryLabel(userData) || "Not provided");
  }

  const fzGenderEl = document.getElementById("userPopoverGender");
  if (fzGenderEl) {
    fzGenderEl.textContent =
      "Gender: " + (genderLabel(userData.gender) || "Not provided");
  }


  // ======================
  // FRIEND COUNT
  // ======================

  if (friends) {

    friends.textContent =
      "Friends: " +
      (userData.friendsCount || 0);

    getRealFriendsCount(
      userId,
      userData.friendsCount
    ).then((n) => {
      if (window.selectedProfileUserId === userId) {
        friends.textContent = "Friends: " + n;
      }
    });

  }


  // ======================
  // LIKE COUNT
  // ======================

  if (likes) {

    likes.textContent =
      "Likes: " +
      (
        userData.likesCount ||
        0
      );

  }


  // ======================
  // SAVE SELECTED USER
  // ======================

  window.selectedProfileUserId =
    userId;


  window.selectedProfileUserData =
    userData;


  // ======================
  // FRIEND / REMOVE BUTTON STATE
  // ======================

  refreshPopoverFriendButtons(userId);


  // ======================
  // RANK + PROGRESS
  // ======================

  showRankCard(
    "userPopoverRank",
    db,
    userId,
    {
      tableButton: true,
      currentUid: auth.currentUser ? auth.currentUser.uid : null
    }
  );


  // ======================
  // SHOW POPOVER
  // ======================

  decorateProfile({
    root: popover,
    avatarEl: document.getElementById("userPopoverPhoto"),
    nameEl: document.getElementById("userPopoverName"),
    uid: userId,
    fb: fzFb,
    context: "home",
    displayName: userData.name || userData.username || ""
  });
  fzSetupProfileNav(popover, nav);

  popover.classList.add(
    "show"
  );

}
// ======================
// LIKE USER
// ======================

const likeUserBtn =
  document.getElementById(
    "likeUserBtn"
  );

if (likeUserBtn) {

  likeUserBtn.addEventListener(
    "click",
    async () => {

      // ======================
      // CHECK LOGIN
      // ======================

      if (!auth.currentUser) {

        alert(
          "Please log in first."
        );

        return;

      }


      // ======================
      // GET TARGET USER
      // ======================

      const targetUserId =
        window.selectedProfileUserId;


      if (!targetUserId) {

        return;

      }


      // ======================
      // DON'T LIKE YOURSELF
      // ======================

      if (
        targetUserId ===
        auth.currentUser.uid
      ) {

        alert(
          "You cannot like yourself."
        );

        return;

      }


      try {

        const likeRef =
          doc(
            db,
            "users",
            targetUserId,
            "likes",
            auth.currentUser.uid
          );


        const likeSnap =
          await getDoc(
            likeRef
          );


        // ======================
        // REMOVE LIKE
        // ======================

        if (likeSnap.exists()) {

          await deleteDoc(
            likeRef
          );
await updateDoc(
  doc(db, "users", targetUserId),
  {
    likesCount: increment(-1)
  }
);

          likeUserBtn.textContent =
            "❤️ Like";


          // Update displayed count
          const likesElement =
            document.getElementById(
              "userPopoverLikes"
            );


          if (likesElement) {

            let currentLikes =
              parseInt(
                likesElement
                  .textContent
                  .replace(
                    /\D/g,
                    ""
                  )
              ) || 0;


            currentLikes =
              Math.max(
                0,
                currentLikes - 1
              );


            likesElement.textContent =
              "Likes: " +
              currentLikes;

          }


          return;

        }


        // ======================
        // ADD LIKE
        // ======================

        await setDoc(
          likeRef,
          {
            userId:
              auth.currentUser.uid,

            timestamp:
              serverTimestamp()
          }
        );
await updateDoc(
  doc(db, "users", targetUserId),
  {
    likesCount: increment(1)
  }
);
        fzLogActivity(targetUserId, "like");

        likeUserBtn.textContent =
          "💔 Unlike";


        // Update displayed count
        const likesElement =
          document.getElementById(
            "userPopoverLikes"
          );


        if (likesElement) {

          let currentLikes =
            parseInt(
              likesElement
                .textContent
                .replace(
                  /\D/g,
                  ""
                )
            ) || 0;


          currentLikes++;


          likesElement.textContent =
            "Likes: " +
            currentLikes;

        }

      } catch (error) {

        console.error(
          "Like user error:",
          error
        );

        alert(
          "Could not update like."
        );

      }

    }
  );

}
// ======================
// CLOSE USER PROFILE POPOVER
// ======================

const closeUserProfilePopover =
  document.getElementById(
    "closeUserProfilePopover"
  );

if (closeUserProfilePopover) {

  closeUserProfilePopover.addEventListener(
    "click",
    () => {

      const popover =
        document.getElementById(
          "userProfilePopover"
        );

      if (popover) {

        popover.classList.remove(
          "show"
        );

      }

    }
  );

}
// ======================
// CLOSE WHEN CLICKING OUTSIDE
// ======================

const userProfilePopover =
  document.getElementById(
    "userProfilePopover"
  );

if (userProfilePopover) {

  userProfilePopover.addEventListener(
    "click",
    (event) => {

      if (
        event.target ===
        userProfilePopover
      ) {

        userProfilePopover.classList.remove(
          "show"
        );

      }

    }
  );

}
// ==================================================
// POPOVER BUTTONS: ADD / ACCEPT / REMOVE FRIEND
// ==================================================

const addFriendBtn =
  document.getElementById("addFriendBtn");

if (addFriendBtn) {

  addFriendBtn.addEventListener("click", async () => {

    const targetUserId = window.selectedProfileUserId;

    addFriendBtn.disabled = true;

    const result = await sendFriendRequestTo(targetUserId);

    if (result === "sent") {
      alert("Friend request sent!");
    }

    applyPopoverFriendState(targetUserId);

  });

}

const removeFriendBtn =
  document.getElementById("removeFriendBtn");

if (removeFriendBtn) {

  removeFriendBtn.addEventListener("click", async () => {

    const targetUserId = window.selectedProfileUserId;
    const targetData = window.selectedProfileUserData || {};

    removeFriendBtn.disabled = true;

    const done = await removeFriend(
      targetUserId,
      targetData.name || targetData.email
    );

    if (!done) {
      applyPopoverFriendState(targetUserId);
    }

  });

}
// ======================
// LOAD FRIEND REQUESTS
// ======================

async function loadFriendRequests() {

  const list =
    document.getElementById(
      "friendRequestsList"
    );

  if (
    !list ||
    !auth.currentUser
  ) {
    return;
  }

  list.innerHTML = "";

  try {

    const requestsQuery =
      query(
        collection(
          db,
          "friendRequests"
        ),
        where(
          "receiverId",
          "==",
          auth.currentUser.uid
        ),
        where(
          "status",
          "==",
          "pending"
        )
      );

    const snapshot =
      await getDocs(
        requestsQuery
      );


    if (snapshot.empty) {

      list.innerHTML = `
        <div style="
          padding:10px;
          color:#aaa;
        ">
          No friend requests
        </div>
      `;

      return;
    }


    for (
      const requestDoc
      of snapshot.docs
    ) {

      const request =
        requestDoc.data();


      // ======================
      // GET SENDER
      // ======================

      const senderSnap =
        await getDoc(
          doc(
            db,
            "users",
            request.senderId
          )
        );


      if (
        !senderSnap.exists()
      ) {
        continue;
      }


      const sender =
        senderSnap.data();


      // ======================
      // REQUEST CONTAINER
      // ======================

      const requestDiv =
        document.createElement(
          "div"
        );

      requestDiv.className =
        "friend-request";


      requestDiv.innerHTML = `

        <img
          src="${
            sender.photoURL ||
            "images/default-profile.png"
          }"
          alt="Profile"
          style="
            width:45px;
            height:45px;
            border-radius:50%;
            object-fit:cover;
          "
        >

        <div style="
          flex:1;
          margin-left:10px;
        ">

          <strong>
            ${escapeHTML(
              sender.name ||
              sender.email ||
              "User"
            )}
          </strong>

          <div style="
            font-size:12px;
            color:#aaa;
          ">
            wants to be your friend
          </div>

        </div>

        <button
          class="accept-request-btn"
          type="button"
        >
          ✅
        </button>

        <button
          class="decline-request-btn"
          type="button"
        >
          ❌
        </button>

      `;


      // ======================
      // ACCEPT
      // ======================

      requestDiv
        .querySelector(
          ".accept-request-btn"
        )
        .addEventListener(
          "click",
          () => {

            acceptFriendRequest(
              requestDoc.id,
              request
            );

          }
        );


      // ======================
      // DECLINE
      // ======================

      requestDiv
        .querySelector(
          ".decline-request-btn"
        )
        .addEventListener(
          "click",
          () => {

            declineFriendRequest(
              requestDoc.id
            );

          }
        );


      list.appendChild(
        requestDiv
      );

    }


  } catch (error) {

    console.error(
      "Load friend requests error:",
      error
    );

  }

}
// ======================
// ACCEPT FRIEND REQUEST
// ======================

async function acceptFriendRequest(
  requestId,
  request
) {

  if (!auth.currentUser) {
    return;
  }

  try {

    const currentUserId =
      auth.currentUser.uid;

    const senderId =
      request.senderId;


    // ======================
    // CREATE FRIEND LINKS
    // ======================

    await setDoc(
      doc(
        db,
        "users",
        currentUserId,
        "friends",
        senderId
      ),
      {
        userId: senderId,
        since: serverTimestamp()
      }
    );


    await setDoc(
      doc(
        db,
        "users",
        senderId,
        "friends",
        currentUserId
      ),
      {
        userId: currentUserId,
        since: serverTimestamp()
      }
    );


    // ======================
    // UPDATE FRIEND COUNTS
    // ======================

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


    // ======================
    // MARK REQUEST ACCEPTED
    // ======================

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
    fzLogActivity(senderId, "friend_accepted");


    // ======================
    // RELOAD REQUESTS
    // ======================

    loadFriendRequests();


    myFriendIds.add(senderId);
    myIncomingRequestIds.delete(senderId);
    onRelationshipsChanged();


    alert(
      "Friend request accepted!"
    );

    return true;


  } catch (error) {

    console.error(
      "Accept friend request error:",
      error
    );

    alert(
      "Could not accept friend request."
    );

    return false;

  }

}


// ======================
// DECLINE FRIEND REQUEST
// ======================

async function declineFriendRequest(
  requestId
) {

  try {

    await deleteDoc(
      doc(
        db,
        "friendRequests",
        requestId
      )
    );


    loadFriendRequests();


  } catch (error) {

    console.error(
      "Decline friend request error:",
      error
    );

    alert(
      "Could not decline friend request."
    );

  }

}
// ======================
// AUTOMATIC FCM REGISTRATION
// ======================

async function registerFCMToken(user) {

  try {

    if (!user) {
      return;
    }

    if (
      !("Notification" in window) ||
      !("PushManager" in window)
    ) {

      console.log(
        "⚠️ Push notifications are not supported in this browser/webview."
      );

      return;
    }

    if (!("serviceWorker" in navigator)) {

      console.log(
        "⚠️ Service workers are not supported."
      );

      return;
    }

    // Register the Firebase messaging service worker.
    // (It was never registered before, so .ready waited forever.)
    const registration =
      await navigator.serviceWorker.register(
        "/firebase-messaging-sw.js"
      );

    await navigator.serviceWorker.ready;

    // ======================
    // NOTIFICATION PERMISSION
    // ======================

    let permission =
      Notification.permission;

    if (permission === "default") {

      // Phones only allow the permission prompt after a tap.
      // Wait for the first tap anywhere, then try again.
      document.addEventListener(
        "click",
        () => {
          registerFCMToken(user).catch(console.error);
        },
        { once: true }
      );

      return;
    }

    if (permission !== "granted") {

      console.log(
        "⚠️ Notification permission denied."
      );

      return;
    }

    // ======================
    // GET FCM TOKEN
    // ======================

    const {
      getMessaging,
      getToken
    } = await import(
      "https://www.gstatic.com/firebasejs/12.0.0/firebase-messaging.js"
    );

    const messaging =
      getMessaging(app);

    const token =
      await getToken(
        messaging,
        {
          vapidKey:
            "BH6XiMfNNPSfvcnvFFtQNawwu1IcW1g25KUnMzvd9WDnB7UgalJoIkCkA4Kz2g_6BvOhCdUP1iY4LTD11xeW2e8",

          serviceWorkerRegistration:
            registration
        }
      );

    if (!token) {

      console.log(
        "⚠️ No FCM token generated."
      );

      return;
    }

    console.log(
      "FCM Token:",
      token
    );

    // Foreground messages (page open): show a popup unless that chat is open
    if (!window.__fcmForegroundHooked) {

      window.__fcmForegroundHooked = true;

      const { onMessage } = await import(
        "https://www.gstatic.com/firebasejs/12.0.0/firebase-messaging.js"
      );

      onMessage(messaging, (payload) => {

        const d = payload.data || {};

        if (d.senderId && d.senderId === selectedFriendId) {
          return;
        }

        try {
          if (notificationSound) {
            notificationSound.play().catch(() => {});
          }
        } catch (e) {}

        registration.showNotification(
          d.title || "Friend Zone Chat City",
          {
            body: d.body || "You have a new message.",
            icon: "/icon-192.png",
            tag: d.senderId || "fzcc",
            renotify: true,
            data: d
          }
        );

      });

    }

    // ======================
    // SAVE TOKEN TO USER
    // ======================

    const userRef =
      doc(db, "users", user.uid);

    await setDoc(
      userRef,
      {
        // Latest device (kept for compatibility)
        fcmToken: token,
        // Every device this account is logged in on
        fcmTokens: arrayUnion(token)
      },
      {
        merge: true
      }
    );

    console.log(
      "✅ FCM token automatically registered for:",
      user.uid
    );

  } catch (error) {

    console.error(
      "❌ Automatic FCM registration error:",
      error
    );

  }

}
// ==================================================
// OPEN CHAT FROM LIVE ROOM
// ==================================================

async function openChatFromURL() {

  const params = new URLSearchParams(
    window.location.search
  );

  const chatUid = params.get("chat");

  if (!chatUid || !auth.currentUser) {
    return;
  }

  // Don't chat with yourself
  if (chatUid === auth.currentUser.uid) {
    return;
  }

  try {

    const userRef = doc(
      db,
      "users",
      chatUid
    );

    const userSnap =
      await getDoc(userRef);

    if (!userSnap.exists()) {
      alert("User not found.");
      return;
    }

    const friend = userSnap.data();

    // ======================
    // SELECT USER
    // ======================

    selectedFriendId =
      chatUid;

    window.selectedFriendId =
      chatUid;

    selectedGroupId = "";

    isGroupChat = false;

    // ======================
    // UPDATE CHAT TITLE
    // ======================

    const title =
      document.querySelector(
        ".header h3"
      );

    if (title) {

      title.textContent =
        friend.name ||
        friend.username ||
        friend.email ||
        "Friend";

    }

    // ======================
    // MARK MESSAGES READ
    // ======================

    await markPrivateMessagesAsRead(
      chatUid
    );

    // ======================
    // LOAD CHAT
    // ======================

    loadMessages();

    // ======================
    // HIGHLIGHT FRIEND
    // ======================

    const friendRow =
      document.querySelector(
        `.friend[data-friend-id="${chatUid}"]`
      );

    if (friendRow) {

      document
        .querySelectorAll(".friend")
        .forEach(item => {
          item.classList.remove("active");
        });

      friendRow.classList.add("active");

    }

    // ======================
    // REMOVE URL PARAMETERS
    // ======================

    window.history.replaceState(
      {},
      document.title,
      window.location.pathname
    );

  } catch (error) {

    console.error(
      "Open chat from URL error:",
      error
    );

  }

}
// ==================================================
// LOGIN CHECK
// ==================================================

onAuthStateChanged(
  auth,
  async (user) => {

    try {

      console.log(
        "Checking login..."
      );



      // ======================
      // ADMIN PANEL BUTTON
      // ======================

      const rightAdminPanelBtn =
        document.getElementById(
          "rightAdminPanelBtn"
        );

      const ADMIN_UID =
        "Ur72jn1ON4Z7zVdJAvgM2orOpnl2";


      // ======================
      // CHECK IF LOGGED OUT
      // ======================

      if (!user) {

        console.log(
          "No user logged in"
        );

        if (rightAdminPanelBtn) {

          rightAdminPanelBtn.style.display =
            "none";

        }

        return;

      }


      console.log(
        "Logged in:",
        user.uid
      );

      // show my banner behind my profile picture in the sidebar
      try { loadMySidebarBanner(fzFb); } catch (e) {}


      // ======================
      // SHOW ADMIN BUTTON
      // ONLY FOR ADMIN
      // ======================

      if (rightAdminPanelBtn) {

        if (
          user.uid ===
          ADMIN_UID
        ) {

          rightAdminPanelBtn.style.display =
            "flex";

        } else {

          rightAdminPanelBtn.style.display =
            "none";

        }

      }


      // ======================
      // ADMIN BUTTON ACTION
      // ======================

      if (
        rightAdminPanelBtn &&
        !rightAdminPanelBtn.dataset.connected
      ) {

        rightAdminPanelBtn.dataset.connected =
          "true";

        rightAdminPanelBtn.addEventListener(
          "click",
          () => {

            if (
              auth.currentUser &&
              auth.currentUser.uid ===
              ADMIN_UID
            ) {

              window.location.href =
                "Admin.html";

            } else {

              alert(
                "❌ Administrator access required."
              );

            }

          }
        );

      }


      // ======================
      // CURRENT USER
      // ======================

      const userRef =
  doc(
    db,
    "users",
    user.uid
  );

const userSnap =
  await getDoc(
    userRef
  );
      // ======================
      // SET ONLINE
      // ======================

      await setDoc(
        userRef,
        {
          online: true,

          lastSeen:
            serverTimestamp()
        },
        {
          merge: true
        }
      );

      // Keep online/offline status accurate (heartbeat) and load titles
      startPresence({ db, auth, doc, updateDoc, serverTimestamp });
      watchTitles({ db, collection, onSnapshot, doc, getDoc });
      // ======================
// LOAD USER NAME
// ======================

if (userSnap.exists()) {

  const data =
    userSnap.data();
currentUserName =
  data.name ||
  data.username ||
  "User";
} else {

  currentUserName =
    "User";

}

// ======================
// FCM RUNS IN BACKGROUND
// ======================

registerFCMToken(user).catch(error => {
  console.error(
    "FCM background error:",
    error
  );
});
      // ======================
      // DISPLAY USERNAME
      // ======================

      const username =
        document.getElementById(
          "username"
        );


      if (username) {

        username.textContent =
          currentUserName;

      }


      // ======================
      // LOAD FRIENDS
      // ======================


      const fzSafe = (label, promise) =>
        Promise.resolve(promise).catch((error) => {
          console.warn(label + " failed:", error);
        });

      const friendsReady = fzSafe("Friends", loadFriends());
      const requestsReady = fzSafe("Friend requests", loadFriendRequests());
      const groupsReady = fzSafe("Groups", loadGroups());
      const profileReady = Promise.all([
        fzSafe("Profile popover", loadMyProfilePopover()),
        fzSafe("Profile picture", loadMyProfilePicture())
      ]);

      await friendsReady;
      await fzSafe("Open chat", openChatFromURL());
      startUnreadMessageListeners();

      const selectorReady = fzSafe("Friend selector", loadFriendSelector());
      fzStartActivity();

      await Promise.all([
        requestsReady,
        groupsReady,
        profileReady,
        selectorReady
      ]);
      console.log(
        "Homepage loaded successfully"
      );


    } catch (error) {

      console.error(
        "HOME ERROR:",
        error
          );


      alert(
        "Homepage error: " +
        error.message
      );

    }

  }
);

// ======================
// MESSAGE INPUT
// ======================

const messageInput =
  document.getElementById(
    "messageInput"
  );

const sendBtn =
  document.getElementById(
    "sendBtn"
  );


// ======================
// TYPING INDICATOR
// ======================

if (messageInput) {

  messageInput.addEventListener(
    "input",
    async () => {

      if (
        !auth.currentUser ||
        !selectedFriendId
      ) {
        return;
      }


      const chatId =
        getChatId(
          auth.currentUser.uid,
          selectedFriendId
        );


      try {

        await setDoc(
          doc(
            db,
            "typing",
            chatId
          ),
          {
            uid:
              auth.currentUser.uid,

            name:
              currentUserName,

            typing:
              true
          }
        );


        clearTimeout(
          typingTimeout
        );


        typingTimeout =
          setTimeout(
            async () => {

              try {

                await setDoc(
                  doc(
                    db,
                    "typing",
                    chatId
                  ),
                  {
                    uid:
                      auth.currentUser.uid,

                    name:
                      currentUserName,

                    typing:
                      false
                  }
                );

              } catch (error) {

                console.error(
                  "Typing update error:",
                  error
                );

              }

            },
            1500
          );

      } catch (error) {

        console.error(
          "Typing error:",
          error
        );

      }

    }
  );

}


// ======================
// SEND TEXT MESSAGE
// ======================
if (sendBtn) {

  sendBtn.addEventListener(
    "click",
    async () => {

      console.log("SEND BUTTON CLICKED");

      if (!auth.currentUser) {

        alert("Please log in first.");

        return;
      }


      const input =
        document.getElementById("messageInput");


      if (!input) {
        return;
      }


      const text =
        input.value.trim();


      if (!text) {
        return;
      }


      try {

        // ======================
        // GROUP MESSAGE
        // ======================

        if (
          isGroupChat &&
          selectedGroupId
        ) {

          await addDoc(
            collection(
              db,
              "groups",
              selectedGroupId,
              "messages"
            ),
            {
              senderId:
                auth.currentUser.uid,

              senderName:
                currentUserName,

              text:
                text,

              timestamp:
                serverTimestamp(),

              read:
                false,

              replyTo:
                replyingTo
                  ? replyingTo.text
                  : null,

              replyToId:
                replyingTo
                  ? replyingTo.id
                  : null
            }
          );


          // Rank points (+3 per message)
          awardMessagePoints(db, auth.currentUser.uid, text);

          // Clear immediately after message is saved

          input.value = "";

          replyingTo = null;

          input.placeholder =
            "Type your message...";


          return;
        }


        // ======================
        // PRIVATE MESSAGE
        // ======================

        if (!selectedFriendId) {

          alert(
            "Select a friend first."
          );

          return;
        }


        const chatId =
          getChatId(
            auth.currentUser.uid,
            selectedFriendId
          );


        await addDoc(
          collection(
            db,
            "chats",
            chatId,
            "messages"
          ),
          {
            senderId:
              auth.currentUser.uid,

            senderName:
              currentUserName,

            text:
              text,

            timestamp:
              serverTimestamp(),

            read:
              false,

            replyTo:
              replyingTo
                ? replyingTo.text
                : null,

            replyToId:
              replyingTo
                ? replyingTo.id
                : null
          }
        );


        // Rank points (+3 per message)
        awardMessagePoints(db, auth.currentUser.uid, text);

        // ======================
        // CLEAR INPUT IMMEDIATELY
        // ======================

        input.value = "";

        replyingTo = null;

        input.placeholder =
          "Type your message...";


        // ======================
        // SEND PUSH NOTIFICATION
        // ======================
        // Do this AFTER clearing
        // the message input.

        try {

          const idToken =
            await auth.currentUser.getIdToken();

          await fetch(
            "/api/send-notification",
            {
              method: "POST",

              headers: {
                "Content-Type":
                  "application/json",
                "Authorization":
                  "Bearer " + idToken
              },

              body: JSON.stringify({

                receiverId:
                  selectedFriendId,

                title:
                  currentUserName,

                body:
                  text || "Sent you a message",

                data: {

                  type:
                    "chat",

                  chatId:
                    chatId,

                  senderId:
                    auth.currentUser.uid,

                  chatUrl:
                    "/Homepage.html?chat=" +
                    auth.currentUser.uid
                }

              })
            }
          );

        } catch (notificationError) {

          console.error(
            "Notification error:",
            notificationError
          );

        }


      } catch (error) {

        console.error(
          "Send message error:",
          error
        );

        alert(
          "Failed to send message: " +
          error.message
        );

      }

    }
  );

}
// ======================
// LOAD PRIVATE MESSAGES
// ======================

function loadMessages() {

  if (
    !selectedFriendId ||
    !auth.currentUser
  ) {
    return;
  }


  // ======================
  // STOP OLD LISTENERS
  // ======================

  if (unsubscribeMessages) {

    unsubscribeMessages();

    unsubscribeMessages = null;

  }


  if (unsubscribeTyping) {

    unsubscribeTyping();

    unsubscribeTyping = null;

  }


  const chatId =
    getChatId(
      auth.currentUser.uid,
      selectedFriendId
    );


  console.log(
    "Loading chat:",
    chatId
  );


  // ======================
  // TYPING LISTENER
  // ======================

  const typingRef =
    doc(
      db,
      "typing",
      chatId
    );


  unsubscribeTyping =
    onSnapshot(
      typingRef,
      (snap) => {

        const typingStatus =
          document.getElementById(
            "typingStatus"
          );


        if (!typingStatus) {
          return;
        }


        if (!snap.exists()) {

          typingStatus.textContent =
            "";

          return;

        }


        const typing =
          snap.data();


        if (
          typing.uid !==
            auth.currentUser.uid &&
          typing.typing
        ) {

          typingStatus.textContent =
            "✍️ " +
            (
              typing.name ||
              "Someone"
            ) +
            " is typing...";

        } else {

          typingStatus.textContent =
            "";

        }

      }
    );


  // ======================
  // MESSAGES REFERENCE
  // ======================

  const messagesRef =
    collection(
      db,
      "chats",
      chatId,
      "messages"
    );


  if (chatId !== lastPrivateChatId) {
    privateMessageLimit = MESSAGE_PAGE_SIZE;
    lastPrivateChatId = chatId;
  }

  const q =
    query(
      messagesRef,
      orderBy(
        "timestamp",
        "desc"
      ),
      limit(privateMessageLimit)
    );


  // ======================
  // MESSAGES LISTENER
  // ======================

  unsubscribeMessages =
    onSnapshot(
      q,
      (snapshot) => {

        const box =
          document.getElementById(
            "messages"
          );


        if (!box) {
          return;
        }


        // ======================
        // CLEAR OLD DISPLAY
        // ======================

        const scrollState = captureChatScroll(box, "p:" + chatId);

        lsCache.clear();

        box.innerHTML = "";

        addLoadOlderButton(
          box,
          snapshot.size,
          privateMessageLimit,
          () => {
            privateMessageLimit += MESSAGE_PAGE_SIZE;
            loadMessages();
          }
        );


        // ======================
        // DISPLAY MESSAGES
        // ======================

        snapshot.docs.slice().reverse().forEach(
          (docSnap) => {

            const data =
              docSnap.data();


            const div =
              document.createElement(
                "div"
              );


            const isMine =
              data.senderId ===
              auth.currentUser.uid;


            div.className =
              isMine
                ? "message sent"
                : "message received";


            // =====================================
            // APPLY SAVED BUBBLE COLORS
            // =====================================

            const savedSentColor =
              lsGet(
                "friendszoneSentBubbleColor"
              ) || "#25D366";


            const savedReceivedColor =
              lsGet(
                "friendszoneReceivedBubbleColor"
              ) || "#ffffff";


            if (isMine) {

              div.style.setProperty(
                "background",
                savedSentColor,
                "important"
              );

            } else {

              div.style.setProperty(
                "background",
                savedReceivedColor,
                "important"
              );

            }


            // =====================================
            // APPLY SAVED MESSAGE EFFECT
            // =====================================

            const savedEffect =
              lsGet(
                "friendszoneMessageEffect"
              ) || "none";


            div.classList.add(
              "message-effect-" +
              savedEffect
            );


            // =====================================
            // APPLY SAVED BUBBLE STYLE
            // =====================================

            const savedBubbleStyle =
              lsGet(
                "friendszoneBubbleStyle"
              ) || "classic";


            div.classList.add(
              "bubble-" +
              savedBubbleStyle +
              "-active"
            );


            // =====================================
            // APPLY SAVED MESSAGE FONT
            // =====================================

            const savedFont =
              lsGet(
                "friendszoneMessageFont"
              ) || "Arial";


            div.style.setProperty(
              "font-family",
              savedFont,
              "important"
            );


            // ======================
            // SENDER NAME COLOR
            // ======================

            const savedNameColor =
              lsGet(
                "friendszoneNameColor"
              ) || "#2196F3";


            let nameStyle = "";


            if (
              savedNameColor ===
              "rainbow"
            ) {

              nameStyle = `
                color: transparent;
                background: linear-gradient(
                  90deg,
                  red,
                  orange,
                  green,
                  blue,
                  purple
                );
                -webkit-background-clip: text;
                background-clip: text;
              `;

            } else {

              nameStyle = `
                color: ${savedNameColor};
              `;

            }


            let html = `

              <b
                class="message-sender-name"
                style="${nameStyle}"
              >
                ${escapeHTML(
                  data.senderName ||
                  "Unknown User"
                )}
              </b><span class="fz-title-slot" data-uid="${escapeHTML(data.senderId || "")}">${titleBadgeHTML(data.senderId)}</span>

              <br>

            `;


            // ======================
            // REPLY PREVIEW
            // ======================

            if (data.replyTo) {

              html += `

                <div style="
                  border-left:3px solid #25D366;
                  padding-left:8px;
                  margin-bottom:5px;
                  font-size:12px;
                  color:#666;
                ">

                  ↩️
                  ${escapeHTML(
                    data.replyTo
                  )}

                </div>

              `;

            }


            // ======================
            // TEXT
            // ======================

            if (data.text) {

              html += `

                <div>
                  ${linkifyHTML(
                    data.text
                  )}
                </div>

              `;

            }
            // ======================
            // IMAGE
            // ======================

            if (data.imageURL) {

              html += `

                <img
                  src="${escapeHTML(
                    data.imageURL
                  )}"
                  class="chat-message-image"
                  alt="Photo"
                  style="
                    max-width:220px;
                    border-radius:10px;
                    margin-top:8px;
                    cursor:zoom-in;
                    display:block;
                  "
                >

              `;

            }
            // ======================
            // AUDIO
            // ======================

            if (data.audioURL) {

              html += `

                <audio
                  controls
                  style="
                    margin-top:8px;
                    width:220px;
                  "
                >

                  <source
                    src="${escapeHTML(
                      data.audioURL
                    )}"
                    type="audio/webm"
                  >

                  Your browser does not
                  support audio.

                </audio>

              `;

            }


            // ======================
            // TIME + READ RECEIPT
            // ======================

            html += `

              <small>

                ${
                  data.timestamp
                    ? data.timestamp
                        .toDate()
                        .toLocaleTimeString(
                          [],
                          {
                            hour:
                              "2-digit",

                            minute:
                              "2-digit"
                          }
                        )
                    : ""
                }

                ${
                  isMine
                    ? (
                        data.read
                          ? " ✓✓"
                          : " ✓"
                      )
                    : ""
                }

              </small>

            `;


            // ======================
            // BUTTONS
            // ======================

            html += `

              <div style="
                margin-top:6px;
              ">

                <button
                  class="reply-message-btn"
                  data-id="${docSnap.id}"
                  data-text="${escapeHTML(
                    data.text || ""
                  )}"
                >
                  ↩️ Reply
                </button>

                ${
                  isMine
                    ? `

                      <button
                        class="delete-message-btn"
                        data-chat="${chatId}"
                        data-id="${docSnap.id}"
                      >
                        🗑 Delete
                      </button>

                    `
                    : ""
                }

              </div>

            `;


            div.innerHTML =
              html;

            // ==============================
            // CHAT IMAGE CLICK
            // ==============================

            const chatImage =
              div.querySelector(
                ".chat-message-image"
              );

            if (chatImage) {

              chatImage.addEventListener(
                "click",
                function () {

                  openPhotoViewer(
                    data.imageURL
                  );

                }
              );

            }
            // =====================================
            // APPLY FONT TO MESSAGE CONTENT
            // =====================================

            const messageFont =
              lsGet(
                "friendszoneMessageFont"
              ) || "Arial";


            div.style.setProperty(
              "font-family",
              messageFont,
              "important"
            );


            div.querySelectorAll(
              "*"
            ).forEach(
              function (element) {

                element.style.setProperty(
                  "font-family",
                  messageFont,
                  "important"
                );

              }
            );


            // ======================
            // APPLY NAME COLOR
            // ======================

            const senderName =
              div.querySelector(
                ".message-sender-name"
              );


            const currentNameColor =
              lsGet(
                "friendszoneNameColor"
              ) || "#2196F3";


            if (senderName) {

              if (
                currentNameColor ===
                "rainbow"
              ) {

                senderName.style.color =
                  "transparent";


                senderName.style.background =
                  "linear-gradient(90deg, red, orange, green, blue, purple)";


                senderName.style.webkitBackgroundClip =
                  "text";


                senderName.style.backgroundClip =
                  "text";


                senderName.classList.add(
                  "friendszone-rainbow-name"
                );

              } else {

                senderName.style.color =
                  currentNameColor;

              }

            }


            // ======================
            // REPLY BUTTON
            // ======================

            const replyButton =
              div.querySelector(
                ".reply-message-btn"
              );


            if (replyButton) {

              replyButton.addEventListener(
                "click",
                () => {

                  replyToMessage(
                    replyButton.dataset.id,
                    replyButton.dataset.text
                  );

                }
              );

            }


            // ======================
            // DELETE BUTTON
            // ======================

            const deleteButton =
              div.querySelector(
                ".delete-message-btn"
              );


            if (deleteButton) {

              deleteButton.addEventListener(
                "click",
                () => {

                  deleteMessage(
                    deleteButton.dataset.chat,
                    deleteButton.dataset.id
                  );

                }
              );

            }


            // ======================
            // ADD MESSAGE TO SCREEN
            // ======================

            box.appendChild(
              div
            );

          }
        );
// ======================
        // SCROLL TO BOTTOM
        // ======================

        restoreChatScroll(box, scrollState);

      },
      (error) => {

        console.error(
          "Load messages error:",
          error
        );

      }
    );

}
// ======================
// LOAD FRIEND SELECTOR
// ======================

async function loadFriendSelector() {

  const select =
    document.getElementById(
      "friendSelect"
    );


  if (!select || !auth.currentUser) {
    return;
  }


  select.innerHTML = "";


  try {

    const users =
      await getFriendUserDocs();


    users.forEach(
      (userDoc) => {

        if (
          userDoc.id ===
          auth.currentUser.uid
        ) {
          return;
        }


        const user =
          userDoc.data();


        const option =
          document.createElement(
            "option"
          );


        option.value =
          userDoc.id;


        option.textContent =
          user.name ||
          user.email ||
          "User";


        select.appendChild(
          option
        );

      }
    );


  } catch (error) {

    console.error(
      "Friend selector error:",
      error
    );

  }

}


// ======================
// CREATE GROUP
// ======================

const createGroupBtn =
  document.getElementById(
    "createGroupBtn"
  );


if (createGroupBtn) {

  createGroupBtn.addEventListener(
    "click",
    async () => {

      if (!auth.currentUser) {

        alert(
          "Please log in first."
        );

        return;

      }


      const groupInput =
        document.getElementById(
          "groupName"
        );


      if (!groupInput) {
        return;
      }


      const groupName =
        groupInput.value.trim();


      if (!groupName) {

        alert(
          "Enter a group name."
        );

        return;

      }


      const members = {};


      members[
        auth.currentUser.uid
      ] = true;


      try {

        const groupRef =
          doc(
            collection(
              db,
              "groups"
            )
          );


        await setDoc(
          groupRef,
          {
            name:
              groupName,

            admin:
              auth.currentUser.uid,

            createdBy:
              auth.currentUser.uid,

            createdAt:
              serverTimestamp(),

            members:
              members
          }
        );


        alert(
          "Group created successfully."
        );


        groupInput.value = "";


        await loadGroups();


      } catch (error) {

        console.error(
          "Create group error:",
          error
        );

        alert(
          "Failed to create group: " +
          error.message
        );

      }

    }
  );

}
// =========================================================
// LOAD GROUPS
// =========================================================

async function loadGroups() {

  const list =
    document.getElementById("groupsList");


  // ======================
  // LOGIN CHECK
  // ======================

  if (
    !list ||
    !auth.currentUser
  ) {

    return;

  }


  // ======================
  // CURRENT USER
  // ======================

  const uid =
    auth.currentUser.uid;


  list.innerHTML = "";


  try {

    // ======================
    // QUERY ONLY MY GROUPS
    // ======================

    const groupsQuery =
      query(
        collection(
          db,
          "groups"
        ),
        where(
          `members.${uid}`,
          "==",
          true
        )
      );


    const snapshot =
      await getDocs(
        groupsQuery
      );


    // ======================
    // NO GROUPS
    // ======================

    if (
      snapshot.empty
    ) {

      list.innerHTML = `

        <div
          style="
            padding:20px;
            text-align:center;
            color:#777;
          "
        >
          👥 No groups yet.
        </div>

      `;

      return;

    }


    // ======================
    // DISPLAY GROUPS
    // ======================

    snapshot.forEach(
      (groupDoc) => {

        const group =
          groupDoc.data();


        // ======================
        // GROUP ITEM
        // ======================

        const div =
          document.createElement(
            "div"
          );


        div.className =
          "friend";


        // ======================
        // GROUP PHOTO
        // ======================

        const photo =
          group.photoURL ||
          group.photo ||
          "images/default-profile.png";


        div.innerHTML = `

          <img
            src="${escapeHTML(photo)}"
            alt="Group Photo"
            class="group-list-photo"
            onerror="
              this.src='images/default-profile.png';
            "
          >

          <span
            style="
              flex:1;
              font-weight:bold;
            "
          >
            ${escapeHTML(
              group.name ||
              "Unnamed Group"
            )}
          </span>

        `;


        // ======================
        // OPEN GROUP
        // ======================

        div.addEventListener(
          "click",
          () => {

            selectedGroupId =
              groupDoc.id;


            selectedFriendId =
              "";


            window.selectedFriendId =
              "";


            isGroupChat =
              true;


            currentGroupAdmin =
              group.admin || "";


            // ======================
            // HEADER
            // ======================

            const title =
              document.querySelector(
                ".header h3"
              );


            if (title) {

              title.textContent =
                group.name ||
                "Group";


              title.style.cursor =
                "pointer";


              title.onclick = () => {

                openGroupAdminPopover(
                  groupDoc.id
                );

              };

            }


            // ======================
            // SHOW ADD MEMBER BUTTON
            // ======================

            showGroupMemberButton();


            // ======================
            // LOAD GROUP MESSAGES
            // ======================

            loadGroupMessages();

          }
        );


        list.appendChild(
          div
        );

      }
    );


  } catch (error) {

    console.error(
      "Load groups error:",
      error
    );


    list.innerHTML = `

      <div
        style="
          padding:20px;
          text-align:center;
          color:#d00;
        "
      >
        ❌ Unable to load groups.
        <br><br>
        ${escapeHTML(
          error.message ||
          "Unknown error"
        )}
      </div>

    `;

  }

}
// ======================
// SHOW GROUP MEMBERS BUTTON
// ======================

function showGroupMemberButton() {

  let button =
    document.getElementById(
      "groupMembersButton"
    );

  if (!button) {

    button =
      document.createElement("button");

    button.id =
      "groupMembersButton";

    button.type =
      "button";

    button.innerHTML =
      "👥 Members";

    button.style.cssText = `
      display:block;
      width:calc(100% - 20px);
      margin:8px 10px;
      padding:10px;
      background:#2196F3;
      color:white;
      border:none;
      border-radius:7px;
      cursor:pointer;
      font-weight:bold;
      font-size:14px;
    `;

    const groupsList =
      document.getElementById(
        "groupsList"
      );

    if (groupsList) {

      groupsList.parentNode.insertBefore(
        button,
        groupsList
      );

    }

    button.addEventListener(
      "click",
      (event) => {

        event.stopPropagation();

        openGroupMembersPopover();

      }
    );

  }

  button.style.display =
    "block";

}
// ======================
// GROUP MEMBERS POPOVER
// ======================

async function openGroupMembersPopover() {

  if (
    !auth.currentUser ||
    !selectedGroupId ||
    !isGroupChat
  ) {

    alert(
      "Please open a group first."
    );

    return;

  }

  try {

    const groupRef =
      doc(
        db,
        "groups",
        selectedGroupId
      );

    const groupSnap =
      await getDoc(groupRef);

    if (!groupSnap.exists()) {

      alert(
        "Group not found."
      );

      return;

    }

    const group =
      groupSnap.data();

    const oldPopover =
      document.getElementById(
        "groupMembersPopover"
      );

    if (oldPopover) {
      oldPopover.remove();
    }

    // ======================
    // CREATE POPOVER
    // ======================

    const popover =
      document.createElement("div");

    popover.id =
      "groupMembersPopover";

    popover.style.cssText = `
      position:fixed;
      top:50%;
      left:50%;
      transform:translate(-50%,-50%);
      width:90%;
      max-width:350px;
      max-height:80vh;
      overflow-y:auto;
      background:white;
      border-radius:16px;
      padding:18px;
      box-shadow:0 8px 30px rgba(0,0,0,0.35);
      z-index:20000;
    `;

    popover.innerHTML = `

      <div style="
        display:flex;
        align-items:center;
        justify-content:space-between;
        margin-bottom:15px;
      ">

        <h3>
          👥 Group Members
        </h3>

        <button
          id="closeGroupMembersPopover"
          type="button"
          style="
            border:none;
            background:#eee;
            width:32px;
            height:32px;
            border-radius:50%;
            cursor:pointer;
            font-size:16px;
          "
        >
          ✕
        </button>

      </div>

      <div
        id="groupMembersList"
      ></div>

      <button
        id="popoverAddMemberBtn"
        type="button"
        style="
          width:100%;
          margin-top:15px;
          padding:11px;
          border:none;
          border-radius:8px;
          background:#2196F3;
          color:white;
          font-weight:bold;
          cursor:pointer;
        "
      >
        ➕ Add Member
      </button>

    `;

    document.body.appendChild(
      popover
    );

    // ======================
    // CLOSE BUTTON
    // ======================

    const closeButton =
      document.getElementById(
        "closeGroupMembersPopover"
      );

    if (closeButton) {

      closeButton.addEventListener(
        "click",
        () => {

          popover.remove();

        }
      );

    }

    // ======================
    // LOAD MEMBERS
    // ======================

    await loadGroupMembersIntoPopover(
      group
    );

    // ======================
    // ADD MEMBER
    // ======================

    const addButton =
      document.getElementById(
        "popoverAddMemberBtn"
      );

    if (addButton) {

      addButton.addEventListener(
        "click",
        () => {

          openAddMemberDialog();

        }
      );

    }

  } catch (error) {

    console.error(
      "Group members popover error:",
      error
    );

    alert(
      "Failed to load members: " +
      error.message
    );

  }

}
// ======================
// LOAD GROUP MEMBERS
// ======================

async function loadGroupMembersIntoPopover(group) {

  const list =
    document.getElementById(
      "groupMembersList"
    );

  if (!list) {
    return;
  }

  list.innerHTML = "";

  const members =
    group.members || {};

  const memberIds =
    Object.keys(members);

  if (memberIds.length === 0) {

    list.innerHTML = `
      <p style="
        text-align:center;
        color:#777;
        padding:15px;
      ">
        No members found.
      </p>
    `;

    return;
  }

  // ======================
  // CHECK CURRENT USER
  // ======================

  const isAdmin =
    auth.currentUser &&
    group.admin ===
      auth.currentUser.uid;


  for (
    const uid of memberIds
  ) {

    try {

      const userSnap =
        await getDoc(
          doc(
            db,
            "users",
            uid
          )
        );

      if (!userSnap.exists()) {
        continue;
      }

      const user =
        userSnap.data();

      const item =
        document.createElement(
          "div"
        );

      item.style.cssText = `
        display:flex;
        align-items:center;
        padding:10px;
        margin-bottom:7px;
        background:#f5f5f5;
        border-radius:10px;
      `;

      const isMemberAdmin =
        group.admin === uid;

      const isOnline = isOnlineNow(user);

      item.innerHTML = `

        <img
          src="${
            escapeHTML(
              user.photoURL ||
              "images/default-profile.png"
            )
          }"
          style="
            width:45px;
            height:45px;
            border-radius:50%;
            object-fit:cover;
            margin-right:10px;
          "
        >

        <div style="
          flex:1;
          min-width:0;
        ">

          <div style="
            font-weight:bold;
            overflow:hidden;
            text-overflow:ellipsis;
          ">

            ${escapeHTML(
              user.name ||
              user.email ||
              "User"
            )}

            ${
              isMemberAdmin
                ? " 👑"
                : ""
            }

          </div>

          <div style="
            font-size:12px;
            color:${
              isOnline
                ? "#25D366"
                : "#888"
            };
            margin-top:3px;
          ">

            ${
              isOnline
                ? "🟢 Online"
                : "⚫ Offline"
            }

          </div>

        </div>

        ${
          isMemberAdmin
            ? `
              <span style="
                background:#ffd700;
                color:#333;
                padding:4px 7px;
                border-radius:10px;
                font-size:10px;
                font-weight:bold;
              ">
                ADMIN
              </span>
            `
            : ""
        }

        ${
          isAdmin &&
          !isMemberAdmin
            ? `
              <button
                class="remove-group-member-btn"
                data-uid="${uid}"
                data-name="${escapeHTML(
                  user.name ||
                  user.email ||
                  "User"
                )}"
                type="button"
                style="
                  margin-left:7px;
                  padding:6px 8px;
                  border:none;
                  border-radius:7px;
                  background:#e53935;
                  color:white;
                  cursor:pointer;
                  font-size:12px;
                "
              >
                🗑
              </button>
            `
            : ""
        }

      `;

      list.appendChild(item);

    } catch (error) {

      console.error(
        "Load member error:",
        error
      );

    }

  }


  // ======================
  // REMOVE BUTTONS
  // ======================

  if (isAdmin) {

    const removeButtons =
      list.querySelectorAll(
        ".remove-group-member-btn"
      );

    removeButtons.forEach(
      button => {

        button.addEventListener(
          "click",
          async () => {

            const uid =
              button.dataset.uid;

            const name =
              button.dataset.name;

            const confirmed =
              confirm(
                `Remove ${name} from this group?`
              );

            if (!confirmed) {
              return;
            }

            await removeGroupMember(
              uid,
              name
            );

          }
        );

      }
    );

  }

}
// ======================
// REMOVE GROUP MEMBER
// ======================

async function removeGroupMember(
  uid,
  name
) {

  if (
    !auth.currentUser ||
    !selectedGroupId
  ) {
    return;
  }

  try {

    const groupRef =
      doc(
        db,
        "groups",
        selectedGroupId
      );

    const groupSnap =
      await getDoc(
        groupRef
      );

    if (!groupSnap.exists()) {

      alert(
        "Group not found."
      );

      return;

    }

    const group =
      groupSnap.data();

    // ======================
    // ADMIN CHECK
    // ======================

    if (
      group.admin !==
      auth.currentUser.uid
    ) {

      alert(
        "Only the group admin can remove members."
      );

      return;

    }

    // ======================
    // DON'T REMOVE ADMIN
    // ======================

    if (
      uid === group.admin
    ) {

      alert(
        "The group admin cannot be removed."
      );

      return;

    }

    // ======================
    // COPY MEMBERS
    // ======================

    const members = {
      ...(group.members || {})
    };

    // Remove member

    delete members[uid];

    // ======================
    // SAVE TO FIREBASE
    // ======================

    await updateDoc(
      groupRef,
      {
        members: members
      }
    );

    console.log(
      `${name} removed from group`
    );

    // ======================
    // RELOAD POPOVER
    // ======================

    const updatedSnap =
      await getDoc(
        groupRef
      );

    if (
      updatedSnap.exists()
    ) {

      await loadGroupMembersIntoPopover(
        updatedSnap.data()
      );

    }

    alert(
      `${name} was removed from the group.`
    );

  } catch (error) {

    console.error(
      "Remove member error:",
      error
    );

    alert(
      "Failed to remove member: " +
      error.message
    );

  }

}
// ======================
// OPEN ADD MEMBER DIALOG
// ======================

async function openAddMemberDialog() {

  if (
    !auth.currentUser ||
    !selectedGroupId ||
    !isGroupChat
  ) {

    alert(
      "Please open a group first."
    );

    return;

  }

  try {

    // ======================
    // GET GROUP
    // ======================

    const groupRef =
      doc(
        db,
        "groups",
        selectedGroupId
      );

    const groupSnap =
      await getDoc(groupRef);

    if (!groupSnap.exists()) {

      alert(
        "Group not found."
      );

      return;

    }

    const group =
      groupSnap.data();

    // ======================
    // CHECK ADMIN
    // ======================

    if (
      group.admin &&
      group.admin !==
        auth.currentUser.uid
    ) {

      alert(
        "Only the group admin can add members."
      );

      return;

    }

    // ======================
    // GET FRIENDS
    // ======================

    const usersSnapshot =
      await getFriendUserDocs();

    const availableFriends = [];

    usersSnapshot.forEach(
      (userDoc) => {

        if (
          userDoc.id ===
          auth.currentUser.uid
        ) {
          return;
        }

        const user =
          userDoc.data();

        // Skip existing members

        if (
          group.members &&
          group.members[userDoc.id]
        ) {
          return;
        }

        availableFriends.push({
          id: userDoc.id,
          name:
            user.name ||
            user.email ||
            "User",
          photoURL:
            user.photoURL ||
            "images/default-profile.png"
        });

      }
    );

    // ======================
    // CREATE POPUP
    // ======================

    const oldDialog =
      document.getElementById(
        "addMemberDialog"
      );

    if (oldDialog) {
      oldDialog.remove();
    }

    const dialog =
      document.createElement("div");

    dialog.id =
      "addMemberDialog";

    dialog.style.cssText = `
      position:fixed;
      top:50%;
      left:50%;
      transform:translate(-50%,-50%);
      width:90%;
      max-width:350px;
      max-height:80vh;
      overflow-y:auto;
      background:white;
      border-radius:15px;
      padding:18px;
      box-shadow:0 8px 30px rgba(0,0,0,0.35);
      z-index:20000;
    `;

    // ======================
    // TITLE
    // ======================

    dialog.innerHTML = `

      <h3 style="
        text-align:center;
        margin-bottom:15px;
      ">
        👥 Add Members
      </h3>

      <p style="
        text-align:center;
        color:#666;
        font-size:13px;
        margin-bottom:12px;
      ">
        Select a friend to add
      </p>

      <div id="availableMembersList"></div>

      <button
        id="closeAddMemberDialog"
        type="button"
        style="
          width:100%;
          margin-top:15px;
          padding:10px;
          border:none;
          border-radius:8px;
          background:#eee;
          cursor:pointer;
          font-weight:bold;
        "
      >
        Cancel
      </button>

    `;

    document.body.appendChild(dialog);

    const membersList =
      document.getElementById(
        "availableMembersList"
      );

    // ======================
    // NO FRIENDS
    // ======================

    if (
      availableFriends.length === 0
    ) {

      membersList.innerHTML = `

        <p style="
          text-align:center;
          color:#777;
          padding:15px;
        ">
          🎉 All your friends
          are already in this group.
        </p>

      `;

    }

    // ======================
    // FRIEND LIST
    // ======================

    availableFriends.forEach(
      (friend) => {

        const item =
          document.createElement("div");

        item.style.cssText = `
          display:flex;
          align-items:center;
          padding:10px;
          margin-bottom:7px;
          background:#f5f5f5;
          border-radius:10px;
          cursor:pointer;
        `;

        item.innerHTML = `

          <img
            src="${escapeHTML(
              friend.photoURL
            )}"
            style="
              width:42px;
              height:42px;
              border-radius:50%;
              object-fit:cover;
              margin-right:10px;
            "
          >

          <span style="
            flex:1;
            font-weight:bold;
          ">
            ${escapeHTML(
              friend.name
            )}
          </span>

          <button
            type="button"
            style="
              border:none;
              background:#2196F3;
              color:white;
              padding:7px 10px;
              border-radius:7px;
              cursor:pointer;
              font-weight:bold;
            "
          >
            Add
          </button>

        `;

        // ======================
        // ADD MEMBER
        // ======================

        const addButton =
          item.querySelector("button");

        addButton.addEventListener(
          "click",
          async (event) => {

            event.stopPropagation();

            await addMemberToGroup(
              friend.id,
              friend.name,
              item,
              addButton
            );

          }
        );

        membersList.appendChild(item);

      }
    );

    // ======================
    // CLOSE
    // ======================

    const closeButton =
      document.getElementById(
        "closeAddMemberDialog"
      );

    if (closeButton) {

      closeButton.addEventListener(
        "click",
        () => {

          dialog.remove();

        }
      );

    }

  } catch (error) {

    console.error(
      "Open add member error:",
      error
    );

    alert(
      "Failed to load friends: " +
      error.message
    );

  }

}
// ======================
// ADD MEMBER TO GROUP
// ======================

async function addMemberToGroup(
  userId,
  userName,
  item,
  addButton
) {

  if (
    !auth.currentUser ||
    !selectedGroupId
  ) {

    return;

  }

  try {

    // ======================
    // GET GROUP
    // ======================

    const groupRef =
      doc(
        db,
        "groups",
        selectedGroupId
      );

    const groupSnap =
      await getDoc(groupRef);

    if (!groupSnap.exists()) {

      alert(
        "Group no longer exists."
      );

      return;

    }

    const group =
      groupSnap.data();

    // ======================
    // CHECK ADMIN
    // ======================

    if (
      group.admin &&
      group.admin !==
        auth.currentUser.uid
    ) {

      alert(
        "Only the group admin can add members."
      );

      return;

    }

    // ======================
    // CHECK EXISTING MEMBER
    // ======================

    if (
      group.members &&
      group.members[userId]
    ) {

      alert(
        "This user is already a member."
      );

      return;

    }

    // ======================
    // DISABLE BUTTON
    // ======================

    addButton.disabled =
      true;

    addButton.textContent =
      "Adding...";

    // ======================
    // ADD MEMBER
    // ======================

    await updateDoc(
      groupRef,
      {
        [`members.${userId}`]:
          true
      }
    );
    fzLogActivity(userId, "group_added", { groupId: groupRef.id, groupName: group.name || "" });

    // ======================
    // SUCCESS
    // ======================

    addButton.textContent =
      "✅ Added";

    addButton.style.background =
      "#4CAF50";

    item.style.opacity =
      "0.6";

    // ======================
    // REFRESH GROUPS
    // ======================

    await loadGroups();

    console.log(
      "Member added:",
      userName,
      userId
    );

  } catch (error) {

    console.error(
      "Add member error:",
      error
    );

    addButton.disabled =
      false;

    addButton.textContent =
      "Add";

    alert(
      "Failed to add member: " +
      error.message
    );

  }

}
// ======================
// LOAD GROUP MESSAGES
// ======================

function loadGroupMessages() {

  if (
    !selectedGroupId ||
    !auth.currentUser
  ) {
    return;
  }


  if (unsubscribeMessages) {

    unsubscribeMessages();

    unsubscribeMessages =
      null;

  }


  if (unsubscribeTyping) {

    unsubscribeTyping();

    unsubscribeTyping =
      null;

  }


  if (selectedGroupId !== lastGroupChatId) {
    groupMessageLimit = MESSAGE_PAGE_SIZE;
    lastGroupChatId = selectedGroupId;
  }

  const q =
    query(
      collection(
        db,
        "groups",
        selectedGroupId,
        "messages"
      ),
      orderBy(
        "timestamp",
        "desc"
      ),
      limit(groupMessageLimit)
    );


  unsubscribeMessages =
    onSnapshot(
      q,
      async (snapshot) => {

        const box =
          document.getElementById(
            "messages"
          );


        if (!box) {
          return;
        }


        const scrollState = captureChatScroll(box, "g:" + selectedGroupId);

        lsCache.clear();

        box.innerHTML = "";

        addLoadOlderButton(
          box,
          snapshot.size,
          groupMessageLimit,
          () => {
            groupMessageLimit += MESSAGE_PAGE_SIZE;
            loadGroupMessages();
          }
        );

        const unreadRefs = [];


        for (const docSnap of snapshot.docs.slice().reverse()) {

          const data =
            docSnap.data();


          // ======================
          // MARK READ
          // ======================

          if (
            data.senderId !==
              auth.currentUser.uid &&
            !data.read
          ) {

            unreadRefs.push(docSnap.ref);

          }


          const div =
            document.createElement(
              "div"
            );


          div.className =
            "message";


          let html = `

            <img class="fz-av fz-av-msg" data-fz-uid="${escapeHTML(data.senderId || "")}" data-fz-name="${escapeHTML(data.senderName || "")}" src="${fzLetterAvatar(data.senderName)}" alt="">
            <b>
              ${escapeHTML(
                data.senderName ||
                "Unknown User"
              )}
            </b><span class="fz-title-slot" data-uid="${escapeHTML(data.senderId || "")}">${titleBadgeHTML(data.senderId)}</span>

            <br>

          `;


          // ======================
          // REPLY
          // ======================

          if (data.replyTo) {

            html += `

              <div style="
                border-left:3px solid #25D366;
                padding-left:8px;
                margin-bottom:5px;
                font-size:12px;
                color:#666;
              ">

                ↩️
                ${escapeHTML(
                  data.replyTo
                )}

              </div>

            `;

          }


          // ======================
          // TEXT
          // ======================

          if (data.text) {

            html += `

              <div>
                ${linkifyHTML(
                  data.text
                )}
              </div>

            `;

          }


          // ======================
          // IMAGE
          // ======================

          if (data.imageURL) {

            html += `

              <img class="chat-message-image" alt="Photo"
                src="${escapeHTML(
                  data.imageURL
                )}"
                style="
                  max-width:220px;
                  border-radius:10px;
                  margin-top:8px;
                "
              >

            `;

          }


          // ======================
          // AUDIO
          // ======================

          if (data.audioURL) {

            html += `

              <audio
                controls
                style="
                  margin-top:8px;
                  width:220px;
                "
              >

                <source
                  src="${escapeHTML(
                    data.audioURL
                  )}"
                  type="audio/webm"
                >

                Your browser does not
                support audio.

              </audio>

            `;

          }


          // ======================
          // TIME
          // ======================

          html += `

            <small>

              ${
                data.timestamp
                  ? data.timestamp
                      .toDate()
                      .toLocaleTimeString(
                        [],
                        {
                          hour:
                            "2-digit",

                          minute:
                            "2-digit"
                        }
                      )
                  : ""
              }

              ${
                data.senderId ===
                auth.currentUser.uid
                  ? (
                      data.read
                        ? " ✓✓"
                        : " ✓"
                    )
                  : ""
              }

            </small>

          `;


          // ======================
          // REPLY BUTTON
          // ======================

          html += `

            <div style="
              margin-top:6px;
            ">

              <button
                class="group-reply-btn"
                data-id="${docSnap.id}"
q                  data.text || ""
                )}"
              >
                ↩️ Reply
              </button>

            </div>

          `;


          div.innerHTML =
            html;


          const replyButton =
            div.querySelector(
              ".group-reply-btn"
            );


          if (replyButton) {

            replyButton.addEventListener(
              "click",
              () => {

                replyToMessage(
                  replyButton.dataset.id,
                  replyButton.dataset.text
                );

              }
            );

          }


          box.appendChild(div);
          fzHydrateAvatars(div);

        }


        restoreChatScroll(box, scrollState);

        // mark everything read in ONE write (was one write per message)
        if (unreadRefs.length) {
          try {
            for (let i = 0; i < unreadRefs.length; i += 400) {
              const batch = writeBatch(db);
              unreadRefs.slice(i, i + 400).forEach((ref) => {
                batch.update(ref, { read: true });
              });
              await batch.commit();
            }
          } catch (error) {
            console.error("Group read error:", error);
          }
        }

      },
      (error) => {

        console.error(
          "Group messages error:",
          error
        );

      }
    );

}
// ======================
// SEND CHAT IMAGE
// ======================

const imageBtn =
  document.getElementById(
    "imageBtn"
  );

const chatImage =
  document.getElementById(
    "chatImage"
  );


if (
  imageBtn &&
  chatImage
) {

  imageBtn.addEventListener(
    "click",
    () => {

      chatImage.click();

    }
  );


  chatImage.addEventListener(
    "change",
    async () => {

      const file =
        chatImage.files[0];


      if (!file) {
        return;
      }


      // ======================
      // CHECK IMAGE
      // ======================

      if (
        !file.type.startsWith(
          "image/"
        )
      ) {

        alert(
          "Please choose an image."
        );

        chatImage.value = "";

        return;

      }


      try {

        // ======================
        // LOGIN CHECK
        // ======================

        if (!auth.currentUser) {

          alert(
            "Please log in first."
          );

          chatImage.value = "";

          return;

        }


        // ======================
        // CHAT CHECK
        // ======================

        if (
          !isGroupChat &&
          !selectedFriendId
        ) {

          alert(
            "Select a friend first."
          );

          chatImage.value = "";

          return;

        }


        // ======================
        // PROCESSING
        // ======================

        imageBtn.disabled =
          true;

        imageBtn.textContent =
          "⏳";


        // ======================
        // CREATE IMAGE
        // ======================

        const image =
          new Image();

        const reader =
          new FileReader();


        reader.onload =
          async function () {

            image.onload =
              async function () {

                // ======================
                // RESIZE
                // ======================

                const maxSize =
                  900;

                let width =
                  image.width;

                let height =
                  image.height;


                if (
                  width > maxSize ||
                  height > maxSize
                ) {

                  if (
                    width > height
                  ) {

                    height =
                      Math.round(
                        height *
                        maxSize /
                        width
                      );

                    width =
                      maxSize;

                  } else {

                    width =
                      Math.round(
                        width *
                        maxSize /
                        height
                      );

                    height =
                      maxSize;

                  }

                }


                // ======================
                // CANVAS
                // ======================

                const canvas =
                  document.createElement(
                    "canvas"
                  );

                canvas.width =
                  width;

                canvas.height =
                  height;


                const context =
                  canvas.getContext(
                    "2d"
                  );


                context.drawImage(
                  image,
                  0,
                  0,
                  width,
                  height
                );


                // ======================
                // COMPRESS
                // ======================

                const imageData =
                  canvas.toDataURL(
                    "image/jpeg",
                    0.70
                  );


                // ======================
                // MESSAGE DATA
                // ======================

                const messageData = {

                  senderId:
                    auth.currentUser.uid,

                  senderName:
                    currentUserName,

                  type:
                    "image",

                  imageURL:
                    imageData,

                  timestamp:
                    serverTimestamp(),

                  read:
                    false,

                  replyTo:
                    replyingTo
                      ? replyingTo.text
                      : null,

                  replyToId:
                    replyingTo
                      ? replyingTo.id
                      : null

                };


                // ======================
                // GROUP IMAGE
                // ======================

                if (
                  isGroupChat &&
                  selectedGroupId
                ) {

                  await addDoc(
                    collection(
                      db,
                      "groups",
                      selectedGroupId,
                      "messages"
                    ),
                    messageData
                  );


                } else {

                  // ======================
                  // PRIVATE IMAGE
                  // ======================

                  const chatId =
                    getChatId(
                      auth.currentUser.uid,
                      selectedFriendId
                    );


                  await addDoc(
                    collection(
                      db,
                      "chats",
                      chatId,
                      "messages"
                    ),
                    messageData
                  );

                }


                // ======================
                // RESET
                // ======================

                chatImage.value =
                  "";

                replyingTo =
                  null;


                imageBtn.disabled =
                  false;

                imageBtn.textContent =
                  "📷";


              };


            image.onerror =
              function () {

                throw new Error(
                  "Could not process image."
                );

              };


            image.src =
              reader.result;

          };


        reader.readAsDataURL(
          file
        );


      } catch (error) {

        console.error(
          "Send image error:",
          error
        );

        alert(
          "Failed to send image: " +
          error.message
        );


        imageBtn.disabled =
          false;

        imageBtn.textContent =
          "📷";

        chatImage.value =
          "";

      }

    }
  );

}

// ======================
// VOICE RECORDING
// ======================

const recordBtn =
  document.getElementById(
    "recordBtn"
  );


// ======================
// VERCEL VOICE BACKEND
// ======================

const VOICE_UPLOAD_URL =
  "/api/upload-voice";


if (recordBtn) {

  recordBtn.addEventListener(
    "click",
    async () => {

      // ======================
      // STOP RECORDING
      // ======================

      if (
        mediaRecorder &&
        mediaRecorder.state ===
          "recording"
      ) {

        mediaRecorder.stop();

        recordBtn.textContent =
          "🎤";

        return;

      }


      // ======================
      // CHECK CHAT
      // ======================

      if (
        !isGroupChat &&
        !selectedFriendId
      ) {

        alert(
          "Select a friend first."
        );

        return;

      }


      // ======================
      // LOGIN CHECK
      // ======================

      if (!auth.currentUser) {

        alert(
          "Please log in first."
        );

        return;

      }


      try {

        // ======================
        // MICROPHONE
        // ======================

        const stream =
          await navigator
            .mediaDevices
            .getUserMedia({
              audio: true
            });


        // ======================
        // CREATE RECORDER
        // ======================

        mediaRecorder =
          new MediaRecorder(
            stream
          );


        audioChunks = [];


        // ======================
        // COLLECT AUDIO
        // ======================

        mediaRecorder.ondataavailable =
          (event) => {

            if (
              event.data &&
              event.data.size > 0
            ) {

              audioChunks.push(
                event.data
              );

            }

          };


        // ======================
        // RECORDING STOPPED
        // ======================

        mediaRecorder.onstop =
          async () => {

            try {

              // ======================
              // STOP MICROPHONE
              // ======================

              stream
                .getTracks()
                .forEach(
                  (track) => {

                    track.stop();

                  }
                );


              // ======================
              // CREATE AUDIO BLOB
              // ======================

              const audioBlob =
                new Blob(
                  audioChunks,
                  {
                    type:
                      "audio/webm"
                  }
                );


              console.log(
                "VOICE RECORDING CREATED:",
                audioBlob.size,
                "bytes"
              );


              if (
                audioBlob.size === 0
              ) {

                alert(
                  "The voice recording is empty."
                );

                return;

              }


              // ======================
              // CREATE FORM DATA
              // ======================

              const formData =
                new FormData();


              formData.append(
                "file",
                audioBlob,
                "voice-" +
                  Date.now() +
                  ".webm"
              );


              // ======================
              // UPLOADING
              // ======================

              recordBtn.textContent =
                "⏳";


              console.log(
                "UPLOADING VOICE..."
              );


              // ======================
              // SEND TO VERCEL
              // ======================

              const response =
                await fetch(
                  VOICE_UPLOAD_URL,
                  {
                    method: "POST",

                    body:
                      formData
                  }
                );


              // ======================
              // READ RESPONSE
              // ======================

              const result =
                await response.json();


              console.log(
                "VOICE BACKEND RESPONSE:",
                result
              );


              if (
                !response.ok ||
                !result.success ||
                !result.audioURL
              ) {

                throw new Error(
                  result.error ||
                  "Voice upload failed."
                );

              }


              // ======================
              // FILEPOST URL
              // ======================

              const audioURL =
                result.audioURL;


              console.log(
                "VOICE URL:",
                audioURL
              );


              // ======================
              // MESSAGE DATA
              // ======================

              const messageData = {

                senderId:
                  auth.currentUser.uid,

                senderName:
                  currentUserName,

                type:
                  "voice",

                audioURL:
                  audioURL,

                timestamp:
                  serverTimestamp(),

                read:
                  false

              };


              // ======================
              // SAVE TO GROUP
              // ======================

              if (
                isGroupChat &&
                selectedGroupId
              ) {

                await addDoc(
                  collection(
                    db,
                    "groups",
                    selectedGroupId,
                    "messages"
                  ),
                  messageData
                );

              }


              // ======================
              // SAVE TO PRIVATE CHAT
              // ======================

              else {

                const chatId =
                  getChatId(
                    auth.currentUser.uid,
                    selectedFriendId
                  );


                await addDoc(
                  collection(
                    db,
                    "chats",
                    chatId,
                    "messages"
                  ),
                  messageData
                );

              }


              console.log(
                "VOICE MESSAGE SAVED"
              );


              // ======================
              // RESET
              // ======================

              audioChunks = [];

              mediaRecorder =
                null;

              recordBtn.textContent =
                "🎤";


            } catch (error) {

              console.error(
                "Voice upload error:",
                error
              );


              alert(
                "Failed to send voice message: " +
                error.message
              );


              recordBtn.textContent =
                "🎤";


              audioChunks = [];

              mediaRecorder =
                null;

            }

          };


        // ======================
        // START RECORDING
        // ======================

        mediaRecorder.start();


        recordBtn.textContent =
          "⏹";


        console.log(
          "VOICE RECORDING STARTED"
        );


      } catch (error) {

        console.error(
          "Microphone error:",
          error
        );


        alert(
          "Microphone permission denied or unavailable."
        );


        recordBtn.textContent =
          "🎤";

      }

    }
  );

}
// ======================
// DELETE PRIVATE MESSAGE
// ======================

async function deleteMessage(
  chatId,
  messageId
) {

  if (
    !confirm(
      "Delete this message?"
    )
  ) {
    return;
  }


  try {

    await deleteDoc(
      doc(
        db,
        "chats",
        chatId,
        "messages",
        messageId
      )
    );


  } catch (error) {

    console.error(
      "Delete message error:",
      error
    );

    alert(
      "Failed to delete message."
    );

  }

}


// ======================
// MAKE AVAILABLE TO HTML
// ======================

window.deleteMessage =
  deleteMessage;


// ======================
// REPLY TO MESSAGE
// ======================

function replyToMessage(
  messageId,
  text
) {

  replyingTo = {

    id:
      messageId,

    text:
      text || ""

  };


  const input =
    document.getElementById(
      "messageInput"
    );


  if (input) {

    input.placeholder =
      "Replying to: " +
      (
        text ||
        "message"
      );

    input.focus();

  }

}


window.replyToMessage =
  replyToMessage;


// ======================
// LOGOUT
// ======================

const logoutBtn =
  document.getElementById(
    "logoutBtn"
  );


if (logoutBtn) {

  logoutBtn.addEventListener(
    "click",
    async () => {

      try {

        if (auth.currentUser) {

          await updateDoc(
            doc(
              db,
              "users",
              auth.currentUser.uid
            ),
            {
              online:
                false,

              lastSeen:
                serverTimestamp()
            }
          );

        }


        await signOut(
          auth
        );


        window.location.href =
          "sign in page.html";


      } catch (error) {

        console.error(
          "Logout error:",
          error
        );

        alert(
          "Logout failed: " +
          error.message
        );

      }

    }
  );

}


// ======================
// OFFLINE STATUS
// ======================

window.addEventListener(
  "beforeunload",
  () => {

    try {

      if (
        auth.currentUser
      ) {

        updateDoc(
          doc(
            db,
            "users",
            auth.currentUser.uid
          ),
          {
            online:
              false,

            lastSeen:
              serverTimestamp()
          }
        ).catch(
          console.error
        );

      }

    } catch (error) {

      console.error(
        "Offline status error:",
        error
      );

    }

  }
);


// ======================
// THEMES + BANNER BUTTONS
// ======================
const appearanceThemesBtnEl = document.getElementById("appearanceThemesBtn");
if (appearanceThemesBtnEl) {
  appearanceThemesBtnEl.addEventListener("click", () => openThemePicker());
}

const settingsBannerBtnEl = document.getElementById("settingsBannerBtn");
if (settingsBannerBtnEl) {
  settingsBannerBtnEl.addEventListener("click", () => {
    if (!auth.currentUser) {
      alert("Please log in first.");
      return;
    }
    pickMyBanner(fzFb, (data) => setSidebarBanner(data));
  });
}

// ======================
// FINISHED
// ======================

console.log(
  "✅ Home.js loaded successfully"
);
// ======================
// PROFILE POPOVER
// ======================

const profilePictureElement =
  document.getElementById("profilePic");

const profilePopoverElement =
  document.getElementById("profilePopover");

if (
  profilePictureElement &&
  profilePopoverElement
) {

  profilePictureElement.addEventListener(
    "click",
    (event) => {

      event.stopPropagation();

      profilePopoverElement.classList.toggle(
        "show"
      );

      if (
        auth.currentUser &&
        profilePopoverElement.classList.contains("show")
      ) {
        showRankCard(
          "myProfileRank",
          db,
          auth.currentUser.uid,
          {
            tableButton: true,
            currentUid: auth.currentUser.uid
          }
        );
      }

    }
  );

  profilePopoverElement.addEventListener(
    "click",
    (event) => {

      event.stopPropagation();

    }
  );

}
// ======================
// VIEW PROFILE POPOVER
// ======================

const viewProfileBtn =
  document.getElementById(
    "viewProfileBtn"
  );

if (viewProfileBtn) {

  viewProfileBtn.addEventListener(
    "click",
    async () => {

      // Close the small profile menu
      if (profilePopoverElement) {

        profilePopoverElement.classList.remove(
          "show"
        );

      }

      await openMyProfilePopover();

    }
  );

}
// ======================
// OPEN MY PROFILE POPOVER
// ======================

async function openMyProfilePopover() {

  if (!auth.currentUser) {

    alert(
      "Please log in first."
    );

    return;

  }

  try {

    // ======================
    // GET CURRENT USER
    // ======================

    const userRef =
      doc(
        db,
        "users",
        auth.currentUser.uid
      );

    const userSnap =
      await getDoc(
        userRef
      );

    if (!userSnap.exists()) {

      alert(
        "Profile not found."
      );

      return;

    }

    const user =
      userSnap.data();


    // ======================
    // REMOVE OLD POPOVER
    // ======================

    const oldPopover =
      document.getElementById(
        "myProfilePopover"
      );

    if (oldPopover) {

      oldPopover.remove();

    }


    // ======================
    // PROFILE POPOVER
    // ======================

    const popover =
      document.createElement(
        "div"
      );

    popover.id =
      "myProfilePopover";

    popover.style.cssText = `
      position:fixed;
      top:50%;
      left:50%;
      transform:translate(-50%,-50%);
      width:90%;
      max-width:350px;
      background:white;
      border-radius:18px;
      padding:20px;
      box-shadow:0 8px 35px rgba(0,0,0,0.35);
      z-index:30000;
      text-align:center;
    `;


    // ======================
    // PROFILE DATA
    // ======================

    const photo =
      user.photoURL ||
      "images/default-profile.png";

    const name =
      user.name ||
      user.email ||
      "User";

    const email =
      user.email ||
      auth.currentUser.email ||
      "No email";

    const online = isOnlineNow(user);


    // ======================
    // PROFILE HTML
    // ======================

    popover.innerHTML = `

      <button
        id="closeMyProfilePopover"
        type="button"
        style="
          position:absolute;
          top:10px;
          right:10px;
          width:32px;
          height:32px;
          border:none;
          border-radius:50%;
          background:#eee;
          cursor:pointer;
          font-size:16px;
        "
      >
        ✕
      </button>


      <img
        src="${escapeHTML(photo)}"
        alt="Profile Picture"
        style="
          width:100px;
          height:100px;
          border-radius:50%;
          object-fit:cover;
          border:3px solid #2196F3;
          margin-bottom:12px;
        "
      >


      <h2 style="
        margin:5px 0;
        color:#222;
      ">

        ${escapeHTML(name)}

      </h2>


      <p style="
        margin:5px 0;
        color:${
          online
            ? "#25D366"
            : "#777"
        };
        font-weight:bold;
      ">

        ${
          online
            ? "🟢 Online"
            : "⚫ Offline"
        }

      </p>


      <div style="
        text-align:left;
        margin-top:18px;
        background:#f5f5f5;
        padding:12px;
        border-radius:10px;
      ">

        <p style="
          margin:6px 0;
        ">

          📧
          <strong>Email:</strong><br>

          <span style="
            word-break:break-word;
            color:#555;
          ">
            ${escapeHTML(email)}
          </span>

        </p>

      </div>


      <div id="myPopoverRank"></div>

      <button
        id="closeProfileButton"
        type="button"
        style="
          width:100%;
          margin-top:15px;
          padding:11px;
          border:none;
          border-radius:8px;
          background:#2196F3;
          color:white;
          font-weight:bold;
          cursor:pointer;
        "
      >
        Close
      </button>

    `;


    // ======================
    // ADD TO PAGE
    // ======================

    document.body.appendChild(
      popover
    );

    // Rank + progress
    showRankCard(
      "myPopoverRank",
      db,
      auth.currentUser.uid,
      {
        tableButton: true,
        currentUid: auth.currentUser.uid
      }
    );


    // ======================
    // CLOSE BUTTON
    // ======================

    const closeButton =
      document.getElementById(
        "closeMyProfilePopover"
      );

    const closeBottomButton =
      document.getElementById(
        "closeProfileButton"
      );


    if (closeButton) {

      closeButton.addEventListener(
        "click",
        () => {

          popover.remove();

        }
      );

    }


    if (closeBottomButton) {

      closeBottomButton.addEventListener(
        "click",
        () => {

          popover.remove();

        }
      );

    }


  } catch (error) {

    console.error(
      "Profile popover error:",
      error
    );

    alert(
      "Failed to load profile: " +
      error.message
    );

  }

}

// ======================
// CREATE GROUP POPOVER
// ======================

const openGroupPopoverButton =
  document.getElementById(
    "openCreateGroupBtn"
  );

const groupPopoverElement =
  document.getElementById(
    "createGroupPopover"
  );

const cancelGroupPopoverButton =
  document.getElementById(
    "cancelCreateGroupBtn"
  );

const groupNameInput =
  document.getElementById(
    "groupName"
  );


// OPEN CREATE GROUP POPOVER

if (
  openGroupPopoverButton &&
  groupPopoverElement
) {

  openGroupPopoverButton.addEventListener(
    "click",
    (event) => {

      event.stopPropagation();

      groupPopoverElement.classList.add(
        "show"
      );

      if (groupNameInput) {

        setTimeout(() => {

          groupNameInput.focus();

        }, 100);

      }

    }
  );

}


// CANCEL CREATE GROUP

if (
  cancelGroupPopoverButton &&
  groupPopoverElement
) {

  cancelGroupPopoverButton.addEventListener(
    "click",
    () => {

      groupPopoverElement.classList.remove(
        "show"
      );

      if (groupNameInput) {

        groupNameInput.value = "";

      }

    }
  );

}


// CLOSE POPOVERS WHEN CLICKING OUTSIDE

document.addEventListener(
  "click",
  (event) => {

    // Profile popover

    if (
      profilePopoverElement &&
      profilePopoverElement.classList.contains(
        "show"
      ) &&
      !profilePopoverElement.contains(
        event.target
      ) &&
      event.target !==
        profilePictureElement
    ) {

      profilePopoverElement.classList.remove(
        "show"
      );

    }


    // Create group popover

    if (
      groupPopoverElement &&
      groupPopoverElement.classList.contains(
        "show"
      ) &&
      !groupPopoverElement.contains(
        event.target
      ) &&
      event.target !==
        openGroupPopoverButton
    ) {

      groupPopoverElement.classList.remove(
        "show"
      );

    }

  }
);
// ======================
// DARK MODE
// ======================

const darkModeBtn =
  document.getElementById(
    "darkModeBtn"
  );


// ======================
// LOAD SAVED THEME
// ======================

const savedTheme =
  localStorage.getItem(
    "friendsZoneTheme"
  );

if (
  savedTheme === "dark"
) {

  document.body.classList.add(
    "dark-mode"
  );

  if (darkModeBtn) {

    darkModeBtn.textContent =
      "☀️";

  }

}


// ======================
// DARK MODE BUTTON
// ======================

if (darkModeBtn) {

  darkModeBtn.addEventListener(
    "click",
    () => {

      document.body.classList.toggle(
        "dark-mode"
      );


      const isDark =
        document.body.classList.contains(
          "dark-mode"
        );


      // ======================
      // SAVE THEME
      // ======================

      localStorage.setItem(
        "friendsZoneTheme",
        isDark
          ? "dark"
          : "light"
      );


      // ======================
      // CHANGE ICON
      // ======================

      darkModeBtn.textContent =
        isDark
          ? "☀️"
          : "🌙";

    }
  );

}
// ======================
// GROUP ADMIN POPOVER
// ======================

function openGroupAdminPopover(groupId) {

  if (!groupId) {
    return;
  }

  const popover =
    document.getElementById(
      "groupAdminPopover"
    );

  if (!popover) {
    console.error(
      "Group admin popover not found."
    );
    return;
  }

  // Save selected group
  selectedGroupId = groupId;

  // Show popover
  popover.classList.add(
    "show"
  );


  // ======================
  // LOAD GROUP DATA
  // ======================

  getDoc(
    doc(
      db,
      "groups",
      groupId
    )
  )
  .then(
    (groupSnap) => {

      if (!groupSnap.exists()) {

        console.error(
          "Group not found."
        );

        popover.classList.remove(
          "show"
        );

        return;

      }


      const group =
        groupSnap.data();

      // ======================
      // GROUP NAME
      // ======================

      const groupName =
        document.getElementById(
          "adminGroupName"
        );

      if (groupName) {

        groupName.textContent =
          group.name ||
          "Unnamed Group";

      }


      // ======================
      // ADMIN
      // ======================

      const adminText =
        document.getElementById(
          "adminGroupAdmin"
        );

      if (adminText) {

        adminText.textContent =
          "👑 Admin: " +
          (
            group.admin ||
            "Unknown"
          );

      }


      // ======================
      // MEMBER COUNT
      // ======================

      const memberText =
        document.getElementById(
          "adminGroupMembers"
        );


      let memberCount = 0;


      if (group.members) {

        memberCount =
          Object.keys(
            group.members
          ).length;

      }


      if (memberText) {

        memberText.textContent =
          "👥 Members: " +
          memberCount;

      }

    }
  )
  .catch(
    (error) => {

      console.error(
        "Group admin panel error:",
        error
      );

    }
  );

}
// ======================
// GROUPS THREE-DOTS BUTTON
// ======================

const groupsMenuBtn =
  document.getElementById("groupsMenuBtn");

if (groupsMenuBtn) {

  groupsMenuBtn.addEventListener(
    "click",
    () => {

      // Make sure a group has been selected
      if (!selectedGroupId) {

        alert(
          "Please select a group first."
        );

        return;
      }

      // Open the existing group popover
      openGroupAdminPopover(
        selectedGroupId
      );

    }
  );

}
// ======================
// GROUP NOTIFICATIONS
// ======================

const groupNotificationsAction =
  document.getElementById(
    "groupNotificationsAction"
  );

if (groupNotificationsAction) {

  groupNotificationsAction.addEventListener(
    "click",
    () => {

      if (!selectedGroupId) {
        alert("Please open a group first.");
        return;
      }

      const key =
        "groupNotifications_" +
        selectedGroupId;

      const current =
        localStorage.getItem(key);

      const enabled =
        current !== "off";

      localStorage.setItem(
        key,
        enabled
          ? "off"
          : "on"
      );

      groupNotificationsAction.textContent =
        enabled
          ? "🔕 Notifications Off"
          : "🔔 Group Notifications";

    }
  );

}
// ======================
// GROUP MEMBERS POPOVER
// ======================

const groupMembersAction =
  document.getElementById(
    "groupMembersAction"
  );

const groupMembersPopover =
  document.getElementById(
    "groupMembersPopover"
  );

const closeGroupMembersPopover =
  document.getElementById(
    "closeGroupMembersPopover"
  );


// OPEN GROUP MEMBERS POPOVER

if (
  groupMembersAction &&
  groupMembersPopover
) {

  groupMembersAction.addEventListener(
    "click",
    () => {

      groupMembersPopover.classList.add(
        "show"
      );

      loadGroupMembers();

    }
  );

}


// CLOSE GROUP MEMBERS POPOVER

if (
  closeGroupMembersPopover &&
  groupMembersPopover
) {

  closeGroupMembersPopover.addEventListener(
    "click",
    () => {

      groupMembersPopover.classList.remove(
        "show"
      );

    }
  );

}
// ======================
// LOAD GROUP MEMBERS
// ======================

async function loadGroupMembers() {

  const membersList =
    document.getElementById(
      "groupMembersList"
    );

  const membersCount =
    document.getElementById(
      "membersPopoverCount"
    );

  if (
    !membersList ||
    !selectedGroupId
  ) {
    return;
  }

  membersList.innerHTML =
    "Loading members...";

  try {

    const groupRef =
      doc(
        db,
        "groups",
        selectedGroupId
      );

    const groupSnap =
      await getDoc(groupRef);

    if (!groupSnap.exists()) {

      membersList.innerHTML =
        "Group not found.";

      return;
    }

    const group =
      groupSnap.data();

const adminGroupPhoto =
  document.getElementById(
    "adminGroupPhoto"
  );

if (adminGroupPhoto) {

  adminGroupPhoto.src =
    group.photoURL ||
    group.photo ||
    "images/default-profile.png";

}
    const members =
      group.members || {};

    const memberIds =
      Object.keys(members);

    if (membersCount) {

      membersCount.textContent =
        "Members: " +
        memberIds.length;

    }

    membersList.innerHTML = "";

    if (memberIds.length === 0) {

      membersList.innerHTML =
        "No members found.";

      return;
    }

    for (
      const uid of memberIds
    ) {

      const userSnap =
        await getDoc(
          doc(
            db,
            "users",
            uid
          )
        );

      const member =
        userSnap.exists()
          ? userSnap.data()
          : {};

      const memberDiv =
        document.createElement(
          "div"
        );

      memberDiv.className =
        "group-member-item";

      memberDiv.innerHTML = `

        <img
          src="${
            escapeHTML(
              member.photoURL ||
              "images/default-profile.png"
            )
          }"
          alt="Profile"
        >

        <div class="group-member-details">

          <strong>
            ${escapeHTML(
              member.name ||
              member.email ||
              "User"
            )}
          </strong>

          <small>
            ${
              uid === group.admin
                ? "👑 Admin"
                : "👤 Member"
            }
          </small>

        </div>

      `;

      membersList.appendChild(
        memberDiv
      );

    }

  } catch (error) {

    console.error(
      "Load group members error:",
      error
    );

    membersList.innerHTML =
      "Failed to load members.";

  }

}
// ======================
// REMOVE GROUP
// ======================

const deleteGroupAction =
  document.getElementById(
    "deleteGroupAction"
  );

if (deleteGroupAction) {

  deleteGroupAction.addEventListener(
    "click",
    async () => {

      // Make sure a group is selected
      if (!selectedGroupId) {

        alert(
          "Please select a group first."
        );

        return;
      }

      // Make sure user is logged in
      if (!auth.currentUser) {

        alert(
          "Please log in first."
        );

        return;
      }

      // Only the admin can remove the group
      if (
        currentGroupAdmin !==
        auth.currentUser.uid
      ) {

        alert(
          "Only the group admin can remove this group."
        );

        return;
      }

      const confirmed =
        confirm(
          "Are you sure you want to remove this group? This cannot be undone."
        );

      if (!confirmed) {
        return;
      }

      try {

        await deleteDoc(
          doc(
            db,
            "groups",
            selectedGroupId
          )
        );

        alert(
          "Group removed successfully."
        );

        // Close popover
        const popover =
          document.getElementById(
            "groupAdminPopover"
          );

        if (popover) {

          popover.classList.remove(
            "show"
          );

        }

        // Close members popover too
        const membersPopover =
          document.getElementById(
            "groupMembersPopover"
          );

        if (membersPopover) {

          membersPopover.classList.remove(
            "show"
          );

        }

        // Clear selected group
        selectedGroupId = "";

        currentGroupAdmin = "";

        isGroupChat = false;

        // Clear messages
        const messages =
          document.getElementById(
            "messages"
          );

        if (messages) {
          messages.innerHTML = "";
        }

        // Reset header
        const title =
          document.querySelector(
            ".header h3"
          );

        if (title) {

          title.textContent =
            "FRIEND ZONE CHAT";

        }

        // Reload groups
        await loadGroups();

      } catch (error) {

        console.error(
          "Remove group error:",
          error
        );

        alert(
          "Failed to remove group: " +
          error.message
        );

      }

    }
  );
}
// ======================
// LEAVE GROUP
// ======================

const leaveGroupAction =
  document.getElementById(
    "leaveGroupAction"
  );

if (leaveGroupAction) {

  leaveGroupAction.addEventListener(
    "click",
    async () => {

      if (!selectedGroupId) {
        alert("Please select a group first.");
        return;
      }

      if (!auth.currentUser) {
        alert("Please log in first.");
        return;
      }

      // Admin should not leave using this button
      if (
        currentGroupAdmin ===
        auth.currentUser.uid
      ) {

        alert(
          "You are the group admin. You cannot leave the group from here. Transfer admin control first."
        );

        return;
      }

      const confirmed =
        confirm(
          "Are you sure you want to leave this group?"
        );

      if (!confirmed) {
        return;
      }

      try {

        const groupRef =
          doc(
            db,
            "groups",
            selectedGroupId
          );

        const groupSnap =
          await getDoc(groupRef);

        if (!groupSnap.exists()) {

          alert("Group no longer exists.");

          return;
        }

        const group =
          groupSnap.data();

        const members =
          {
            ...(group.members || {})
          };

        delete members[
          auth.currentUser.uid
        ];

        await updateDoc(
          groupRef,
          {
            members: members
          }
        );

        alert(
          "You left the group."
        );

        // Close group popover
        const groupPopover =
          document.getElementById(
            "groupAdminPopover"
          );

const closeGroupAdminPopover =
  document.getElementById(
    "closeGroupAdminPopover"
  );
        if (groupPopover) {

          groupPopover.classList.remove(
            "show"
          );

        }

        // Close members popover
        const membersPopover =
          document.getElementById(
            "groupMembersPopover"
          );

        if (membersPopover) {

          membersPopover.classList.remove(
            "show"
          );

        }

        // Reset selected group
        selectedGroupId = "";

        currentGroupAdmin = "";

        isGroupChat = false;

        // Clear messages
        const messages =
          document.getElementById(
            "messages"
          );

        if (messages) {
          messages.innerHTML = "";
        }

        // Reset header
        const title =
          document.querySelector(
            ".header h3"
          );

        if (title) {

          title.textContent =
            "FRIEND ZONE CHAT";

        }

        // Reload groups
        await loadGroups();

      } catch (error) {

        console.error(
          "Leave group error:",
          error
        );

        alert(
          "Failed to leave group: " +
          error.message
        );

      }

    }
  );

}
// ======================
// RENAME GROUP
// ======================

const renameGroupAction =
  document.getElementById(
    "renameGroupAction"
  );

const renameGroupPopover =
  document.getElementById(
    "renameGroupPopover"
  );

const renameGroupInput =
  document.getElementById(
    "renameGroupInput"
  );

const closeRenameGroupPopover =
  document.getElementById(
    "closeRenameGroupPopover"
  );

const cancelRenameGroupBtn =
  document.getElementById(
    "cancelRenameGroupBtn"
  );

const saveRenameGroupBtn =
  document.getElementById(
    "saveRenameGroupBtn"
  );


// ======================
// OPEN RENAME POPOVER
// ======================

if (
  renameGroupAction &&
  renameGroupPopover
) {

  renameGroupAction.addEventListener(
    "click",
    async () => {

      if (!selectedGroupId) {

        alert(
          "Please select a group first."
        );

        return;
      }

      if (!auth.currentUser) {

        alert(
          "Please log in first."
        );

        return;
      }


      // Only admin can rename

      if (
        currentGroupAdmin !==
        auth.currentUser.uid
      ) {

        alert(
          "Only the group admin can rename this group."
        );

        return;
      }


      try {

        const groupSnap =
          await getDoc(
            doc(
              db,
              "groups",
              selectedGroupId
            )
          );

        if (!groupSnap.exists()) {

          alert(
            "Group not found."
          );

          return;
        }


        const group =
          groupSnap.data();


        if (renameGroupInput) {

          renameGroupInput.value =
            group.name || "";

        }


        renameGroupPopover.classList.add(
          "show"
        );


        if (renameGroupInput) {

          setTimeout(
            () => {

              renameGroupInput.focus();

              renameGroupInput.select();

            },
            100
          );

        }

      } catch (error) {

        console.error(
          "Open rename group error:",
          error
        );

      }

    }
  );

}


// ======================
// CLOSE RENAME POPOVER
// ======================

function closeRenameGroup() {

  if (renameGroupPopover) {

    renameGroupPopover.classList.remove(
      "show"
    );

  }

  if (renameGroupInput) {

    renameGroupInput.value = "";

  }

}


if (closeRenameGroupPopover) {

  closeRenameGroupPopover.addEventListener(
    "click",
    closeRenameGroup
  );

}


if (cancelRenameGroupBtn) {

  cancelRenameGroupBtn.addEventListener(
    "click",
    closeRenameGroup
  );

}


// ======================
// SAVE NEW GROUP NAME
// ======================

if (saveRenameGroupBtn) {

  saveRenameGroupBtn.addEventListener(
    "click",
    async () => {

      if (!selectedGroupId) {

        alert(
          "Please select a group first."
        );

        return;
      }

      if (!auth.currentUser) {

        alert(
          "Please log in first."
        );

        return;
      }


      // Admin check

      if (
        currentGroupAdmin !==
        auth.currentUser.uid
      ) {

        alert(
          "Only the group admin can rename this group."
        );

        return;
      }


      const newName =
        renameGroupInput
          ? renameGroupInput.value.trim()
          : "";


      if (!newName) {

        alert(
          "Please enter a group name."
        );

        return;
      }


      try {

        saveRenameGroupBtn.disabled =
          true;

        saveRenameGroupBtn.textContent =
          "Saving...";


        await updateDoc(
          doc(
            db,
            "groups",
            selectedGroupId
          ),
          {
            name: newName
          }
        );


        // Update header

        const title =
          document.getElementById(
            "chatHeaderTitle"
          );

        if (title) {

          title.textContent =
            newName;

        }


        // Close rename popover

        closeRenameGroup();


        // Close admin popover

        if (
          groupAdminPopover
        ) {

          groupAdminPopover.classList.remove(
            "show"
          );

        }


        // Reload groups list

        await loadGroups();


        console.log(
          "Group renamed successfully."
        );


      } catch (error) {

        console.error(
          "Rename group error:",
          error
        );

        alert(
          "Failed to rename group: " +
          error.message
        );

      } finally {

        saveRenameGroupBtn.disabled =
          false;

        saveRenameGroupBtn.textContent =
          "Save";

      }

    }
  );

}


// ======================
// ENTER KEY TO SAVE
// ======================

if (renameGroupInput) {

  renameGroupInput.addEventListener(
    "keydown",
    (event) => {

      if (
        event.key === "Enter"
      ) {

        event.preventDefault();

        if (saveRenameGroupBtn) {

          saveRenameGroupBtn.click();

        }

      }

    }
  );

}
// ======================
// CHANGE GROUP PHOTO
// ======================

const changeGroupPhotoAction =
  document.getElementById(
    "changeGroupPhotoAction"
  );

const changeGroupPhotoPopover =
  document.getElementById(
    "changeGroupPhotoPopover"
  );

const closeChangeGroupPhotoPopover =
  document.getElementById(
    "closeChangeGroupPhotoPopover"
  );

const cancelChangeGroupPhotoBtn =
  document.getElementById(
    "cancelChangeGroupPhotoBtn"
  );

const chooseGroupPhotoBtn =
  document.getElementById(
    "chooseGroupPhotoBtn"
  );

const groupPhotoInput =
  document.getElementById(
    "groupPhotoInput"
  );

const groupPhotoPreview =
  document.getElementById(
    "groupPhotoPreview"
  );

const saveGroupPhotoBtn =
  document.getElementById(
    "saveGroupPhotoBtn"
  );

let selectedGroupPhotoFile = null;


// ======================
// OPEN POPOVER
// ======================

if (
  changeGroupPhotoAction &&
  changeGroupPhotoPopover
) {

  changeGroupPhotoAction.addEventListener(
    "click",
    async () => {

      if (!selectedGroupId) {

        alert(
          "Please select a group first."
        );

        return;
      }

      if (!auth.currentUser) {

        alert(
          "Please log in first."
        );

        return;
      }

      if (
        currentGroupAdmin !==
        auth.currentUser.uid
      ) {

        alert(
          "Only the group admin can change the group photo."
        );

        return;
      }

      selectedGroupPhotoFile = null;

      if (groupPhotoInput) {
        groupPhotoInput.value = "";
      }

      try {

        const groupSnap =
          await getDoc(
            doc(
              db,
              "groups",
              selectedGroupId
            )
          );

        if (groupSnap.exists()) {

          const group =
            groupSnap.data();

          groupPhotoPreview.src =
            group.photoURL ||
            group.photo ||
            "images/default-profile.png";

        } else {

          groupPhotoPreview.src =
            "images/default-profile.png";

        }

      } catch (error) {

        console.error(
          "Load group photo error:",
          error
        );

        groupPhotoPreview.src =
          "images/default-profile.png";

      }

      changeGroupPhotoPopover.classList.add(
        "show"
      );

    }
  );

}


// ======================
// CHOOSE PHOTO
// ======================

if (chooseGroupPhotoBtn) {

  chooseGroupPhotoBtn.addEventListener(
    "click",
    () => {

      if (groupPhotoInput) {

        groupPhotoInput.click();

      }

    }
  );

}


// ======================
// PREVIEW PHOTO
// ======================

if (groupPhotoInput) {

  groupPhotoInput.addEventListener(
    "change",
    () => {

      const file =
        groupPhotoInput.files[0];

      if (!file) {
        return;
      }


      // CHECK IMAGE

      if (
        !file.type.startsWith(
          "image/"
        )
      ) {

        alert(
          "Please choose an image."
        );

        groupPhotoInput.value = "";

        return;
      }


      selectedGroupPhotoFile =
        file;


      const reader =
        new FileReader();


      reader.onload =
        (event) => {

          if (groupPhotoPreview) {

            groupPhotoPreview.src =
              event.target.result;

          }

        };


      reader.readAsDataURL(file);

    }
  );

}


// ======================
// CLOSE POPOVER
// ======================

function closeChangeGroupPhoto() {

  if (
    changeGroupPhotoPopover
  ) {

    changeGroupPhotoPopover.classList.remove(
      "show"
    );

  }

  selectedGroupPhotoFile =
    null;

  if (groupPhotoInput) {

    groupPhotoInput.value = "";

  }

}


if (
  closeChangeGroupPhotoPopover
) {

  closeChangeGroupPhotoPopover.addEventListener(
    "click",
    (event) => {

      event.preventDefault();

      event.stopPropagation();

      closeChangeGroupPhoto();

    }
  );

}


if (
  cancelChangeGroupPhotoBtn
) {

  cancelChangeGroupPhotoBtn.addEventListener(
    "click",
    (event) => {

      event.preventDefault();

      event.stopPropagation();

      closeChangeGroupPhoto();

    }
  );

}


// ======================
// SAVE GROUP PHOTO
// ======================

if (saveGroupPhotoBtn) {

  saveGroupPhotoBtn.addEventListener(
    "click",
    async () => {

      if (!selectedGroupId) {

        alert(
          "Please select a group first."
        );

        return;
      }


      if (!auth.currentUser) {

        alert(
          "Please log in first."
        );

        return;
      }


      if (
        currentGroupAdmin !==
        auth.currentUser.uid
      ) {

        alert(
          "Only the group admin can change the group photo."
        );

        return;
      }


      if (!selectedGroupPhotoFile) {

        alert(
          "Please choose a photo first."
        );

        return;
      }


      try {

        saveGroupPhotoBtn.disabled =
          true;

        saveGroupPhotoBtn.textContent =
          "Saving...";


        // =================================
        // READ IMAGE
        // =================================

        const reader =
          new FileReader();


        reader.onload =
          async (event) => {

            try {

              const image =
                new Image();


              image.onload =
                async () => {

                  // =================================
                  // COMPRESS IMAGE
                  // =================================

                  const canvas =
                    document.createElement(
                      "canvas"
                    );


                  const maxSize =
                    500;


                  let width =
                    image.width;

                  let height =
                    image.height;


                  if (
                    width > maxSize ||
                    height > maxSize
                  ) {

                    if (
                      width > height
                    ) {

                      height =
                        Math.round(
                          height *
                          maxSize /
                          width
                        );

                      width =
                        maxSize;

                    } else {

                      width =
                        Math.round(
                          width *
                          maxSize /
                          height
                        );

                      height =
                        maxSize;

                    }

                  }


                  canvas.width =
                    width;

                  canvas.height =
                    height;


                  const context =
                    canvas.getContext(
                      "2d"
                    );


                  context.drawImage(
                    image,
                    0,
                    0,
                    width,
                    height
                  );


                  // =================================
                  // CREATE SMALL DATA URL
                  // =================================

                  const photoURL =
                    canvas.toDataURL(
                      "image/jpeg",
                      0.70
                    );


                  // =================================
                  // SAVE TO FIRESTORE
                  // =================================

                  await updateDoc(
                    doc(
                      db,
                      "groups",
                      selectedGroupId
                    ),
                    {
                      photoURL:
                        photoURL
                    }
                  );


                  // =================================
                  // UPDATE CURRENT ADMIN PHOTO
                  // =================================

                  const adminGroupPhoto =
                    document.getElementById(
                      "adminGroupPhoto"
                    );


                  if (
                    adminGroupPhoto
                  ) {

                    adminGroupPhoto.src =
                      photoURL;

                  }


                  // =================================
                  // UPDATE GROUP INFO PHOTO
                  // =================================

                  const groupInfoPhoto =
                    document.getElementById(
                      "groupInfoPhoto"
                    );


                  if (
                    groupInfoPhoto
                  ) {

                    groupInfoPhoto.src =
                      photoURL;

                  }


                  // =================================
                  // CLOSE PHOTO POPOVER
                  // =================================

                  closeChangeGroupPhoto();


                  // =================================
                  // CLOSE ADMIN POPOVER
                  // =================================

                  if (
                    groupAdminPopover
                  ) {

                    groupAdminPopover.classList.remove(
                      "show"
                    );

                  }


                  // =================================
                  // RELOAD GROUPS
                  // =================================

                  if (
                    typeof loadGroups ===
                    "function"
                  ) {

                    await loadGroups();

                  }


                  alert(
                    "Group photo updated successfully."
                  );

                };


              image.onerror =
                () => {

                  throw new Error(
                    "Could not read the selected image."
                  );

                };


              image.src =
                event.target.result;

            } catch (error) {

              console.error(
                "Image processing error:",
                error
              );

              alert(
                "Failed to process group photo: " +
                error.message
              );

            } finally {

              saveGroupPhotoBtn.disabled =
                false;

              saveGroupPhotoBtn.textContent =
                "Save";

            }

          };


        reader.onerror =
          () => {

            throw new Error(
              "Could not read the selected file."
            );

          };


        reader.readAsDataURL(
          selectedGroupPhotoFile
        );


      } catch (error) {

        console.error(
          "Change group photo error:",
          error
        );

        alert(
          "Failed to change group photo: " +
          error.message
        );


        saveGroupPhotoBtn.disabled =
          false;

        saveGroupPhotoBtn.textContent =
          "Save";

      }

    }
  );

}
// ======================
// GROUP ADMIN POPOVER
// ======================

const groupAdminPopover =
  document.getElementById(
    "groupAdminPopover"
  );

const closeGroupAdminPopover =
  document.getElementById(
    "closeGroupAdminPopover"
  );


// ======================
// CLOSE GROUP ADMIN POPOVER
// ======================

if (
  closeGroupAdminPopover &&
  groupAdminPopover
) {

  closeGroupAdminPopover.addEventListener(
    "click",
    (event) => {

      event.preventDefault();

      event.stopPropagation();

      groupAdminPopover.classList.remove(
        "show"
      );

    }
  );

}
// ======================
// GROUP INFO POPOVER
// ======================

const groupInfoAction =
  document.getElementById(
    "groupInfoAction"
  );

const groupInfoPopover =
  document.getElementById(
    "groupInfoPopover"
  );

const closeGroupInfoPopover =
  document.getElementById(
    "closeGroupInfoPopover"
  );


// ======================
// OPEN GROUP INFO
// ======================

if (
  groupInfoAction &&
  groupInfoPopover
) {

  groupInfoAction.addEventListener(
    "click",
    async () => {

      if (!selectedGroupId) {

        alert(
          "Please select a group first."
        );

        return;
      }

      try {

        const groupSnap =
          await getDoc(
            doc(
              db,
              "groups",
              selectedGroupId
            )
          );

        if (!groupSnap.exists()) {

          alert(
            "Group not found."
          );

          return;
        }

        const group =
          groupSnap.data();

        const members =
          group.members || {};

        const memberIds =
          Object.keys(members);


        // Group name

        const groupName =
          document.getElementById(
            "groupInfoGroupName"
          );

        if (groupName) {

          groupName.textContent =
            group.name ||
            "Unnamed Group";

        }


        // Title

        const infoTitle =
          document.getElementById(
            "groupInfoName"
          );

        if (infoTitle) {

          infoTitle.textContent =
            group.name ||
            "Group Info";

        }


        // Members

        const memberCount =
          document.getElementById(
            "groupInfoMembers"
          );

        if (memberCount) {

          memberCount.textContent =
            memberIds.length;

        }


        // Group ID

        const groupId =
          document.getElementById(
            "groupInfoId"
          );

        if (groupId) {

          groupId.textContent =
            selectedGroupId;

        }


        // ======================
        // GET ADMIN NAME
        // ======================

        const adminElement =
          document.getElementById(
            "groupInfoAdmin"
          );

        if (adminElement) {

          if (group.admin) {

            const adminSnap =
              await getDoc(
                doc(
                  db,
                  "users",
                  group.admin
                )
              );

            if (
              adminSnap.exists()
            ) {

              const admin =
                adminSnap.data();

              adminElement.textContent =
                admin.name ||
                admin.email ||
                "Unknown Admin";

            } else {

              adminElement.textContent =
                "Unknown Admin";

            }

          } else {

            adminElement.textContent =
              "Unknown Admin";

          }

        }


        // ======================
        // CREATED DATE
        // ======================

        const createdElement =
          document.getElementById(
            "groupInfoCreated"
          );

        if (createdElement) {

          if (
            group.createdAt &&
            group.createdAt.toDate
          ) {

            createdElement.textContent =
              group.createdAt
                .toDate()
                .toLocaleDateString(
                  [],
                  {
                    year:
                      "numeric",

                    month:
                      "short",

                    day:
                      "numeric"
                  }
                );

          } else {

            createdElement.textContent =
              "Unknown";

          }

        }


        // ======================
        // SHOW POPOVER
        // ======================

        groupInfoPopover.classList.add(
          "show"
        );

      } catch (error) {

        console.error(
          "Group info error:",
          error
        );

        alert(
          "Failed to load group information: " +
          error.message
        );

      }

    }
  );

}


// ======================
// CLOSE GROUP INFO
// ======================

if (
  closeGroupInfoPopover &&
  groupInfoPopover
) {

  closeGroupInfoPopover.addEventListener(
    "click",
    (event) => {

      event.preventDefault();

      event.stopPropagation();

      groupInfoPopover.classList.remove(
        "show"
      );

    }
  );

}
// ==================================================
// LOAD MY PROFILE POPOVER
// ==================================================

async function loadMyProfilePopover() {

  // ======================
  // CHECK LOGIN
  // ======================

  if (!auth.currentUser) {
    return;
  }


  try {

    const uid =
      auth.currentUser.uid;


    // ======================
    // GET USER DOCUMENT
    // ======================

    const userRef =
      doc(
        db,
        "users",
        uid
      );


    const userSnap =
      await getDoc(
        userRef
      );


    if (!userSnap.exists()) {

      console.error(
        "My profile document not found."
      );

      return;

    }


    const userData =
      userSnap.data();


    // ==================================================
    // PROFILE PHOTO
    // ==================================================

    const photo =
      document.getElementById(
        "myProfilePopoverPhoto"
      );


    if (photo) {

      photo.src =
        userData.photoURL ||
        "images/default-profile.png";

    }


    // ==================================================
    // NAME
    // ==================================================

    const name =
      document.getElementById(
        "myProfilePopoverName"
      );


    if (name) {

      name.textContent =
        userData.name ||
        userData.username ||
        userData.email ||
        "User";

    }


    // ==================================================
    // EMAIL
    // ==================================================

    const email =
      document.getElementById(
        "myProfilePopoverEmail"
      );


    if (email) {

      email.textContent =
        userData.email ||
        auth.currentUser.email ||
        "No email";

    }


    // ==================================================
    // ONLINE STATUS
    // ==================================================

    const status =
      document.getElementById(
        "myProfilePopoverStatus"
      );


    if (status) {

      status.textContent = isOnlineNow(userData) ? "🟢 Online" : "⚫ Offline";

    }


    // ==================================================
    // LIKES
    // ==================================================

    const likes =
      document.getElementById(
        "myProfileLikes"
      );


    if (likes) {

      likes.textContent =
        userData.likesCount ||
        0;

    }


    // ==================================================
    // FRIENDS
    // ==================================================

    const friends =
      document.getElementById(
        "myProfileFriends"
      );


    if (friends) {

      friends.textContent =
        userData.friendsCount ||
        0;

    // real number of friends (counted from the friends list)
    getRealFriendsCount(
      auth.currentUser.uid,
      userData.friendsCount
    ).then((n) => {
      friends.textContent = n;
    });

    }


    // ==================================================
    // USERNAME
    // ==================================================

    const username =
      document.getElementById(
        "myProfileUsername"
      );


    if (username) {

      username.textContent =
        "Username: " +
        (
          userData.username ||
          userData.name ||
          "Not set"
        );

    }


    // ==================================================
    // AGE
    // ==================================================

    const age =
      document.getElementById(
        "myProfileAge"
      );


    let calculatedAge =
      "—";


    if (userData.dob) {

      const birthDate =
        new Date(
          userData.dob
        );

      const today =
        new Date();


      calculatedAge =
        today.getFullYear() -
        birthDate.getFullYear();


      const monthDifference =
        today.getMonth() -
        birthDate.getMonth();


      if (
        monthDifference < 0 ||
        (
          monthDifference === 0 &&
          today.getDate() <
          birthDate.getDate()
        )
      ) {

        calculatedAge--;

      }

    }


    if (age) {

      age.textContent =
        "Age: " +
        (
          calculatedAge === "—"
            ? "Not set"
            : calculatedAge
        );

    }


    // ==================================================
    // NATIONALITY
    // ==================================================

    const nationality =
      document.getElementById(
        "myProfileNationality"
      );


    if (nationality) {

      nationality.textContent = "Country: " + (countryLabel(userData) || "Not set");

    }


    // ==================================================
    // GENDER
    // ==================================================

    const gender =
      document.getElementById(
        "myProfileGender"
      );


    if (gender) {

      gender.textContent = "Gender: " + (genderLabel(userData.gender) || "Not set");

    }


    // ==================================================
    // PHONE
    // ==================================================

    const phone =
      document.getElementById(
        "myProfilePhone"
      );


    if (phone) {

      phone.textContent =
        "Phone: " +
        (
          userData.phone ||
          "Not set"
        );

    }


    // ==================================================
    // PROFILE PROGRESS
    // ==================================================

    let completed =
      0;

    let total =
      6;


    if (userData.name) {
      completed++;
    }

    if (
      userData.photoURL
    ) {
      completed++;
    }

    if (userData.dob) {
      completed++;
    }

    if (userData.countryCode || userData.country || userData.nationality) {
      completed++;
    }

    if (userData.gender) {
      completed++;
    }

    if (userData.phone) {
      completed++;
    }


    const progress =
      Math.round(
        (
          completed /
          total
        ) * 100
      );


    const progressBar =
      document.getElementById(
        "myProfileProgress"
      );


    const progressText =
      document.getElementById(
        "myProfileProgressText"
      );


    if (progressBar) {

      progressBar.style.width =
        progress + "%";

    }


    if (progressText) {

      progressText.textContent =
        progress +
        "% Complete";

    }


  } catch (error) {

    console.error(
      "Load my profile error:",
      error
    );

  }

}
// ==================================================
// EDIT MY PROFILE
// ==================================================

const editMyProfileBtn =
  document.getElementById(
    "editMyProfileBtn"
  );

const editProfilePanel =
  document.getElementById(
    "editProfilePanel"
  );

const cancelEditProfileBtn =
  document.getElementById(
    "cancelEditProfileBtn"
  );

const saveProfileBtn =
  document.getElementById(
    "saveProfileBtn"
  );


// ==================================================
// OPEN EDIT PROFILE
// ==================================================

if (editMyProfileBtn) {

  editMyProfileBtn.addEventListener(
    "click",
    async () => {

      if (!auth.currentUser) {
        return;
      }

      try {

        const userRef =
          doc(
            db,
            "users",
            auth.currentUser.uid
          );

        const userSnap =
          await getDoc(
            userRef
          );

        if (!userSnap.exists()) {
          return;
        }

        const userData =
          userSnap.data();


        // ======================
        // FILL FORM
        // ======================

        document.getElementById(
          "editProfileUsername"
        ).value =
          userData.username ||
          "";

        document.getElementById(
          "editProfileName"
        ).value =
          userData.name ||
          "";

        document.getElementById(
          "editProfileDob"
        ).value =
          userData.dob ||
          "";

        fillCountrySelect(
          document.getElementById("editProfileNationality"),
          countryIsoOf(userData),
          "Select your country"
        );

        document.getElementById(
          "editProfileGender"
        ).value =
          userData.gender ||
          "";

        {
          const phoneParts = splitStoredPhone(userData.phone, userData.phoneCountry);
          fillDialSelect(
            document.getElementById("editProfilePhoneDial"),
            phoneParts.iso || userData.phoneCountry || countryIsoOf(userData) || "UG"
          );
          document.getElementById("editProfilePhone").value = phoneParts.national;
        }


        // ======================
        // SHOW EDIT PANEL
        // ======================

        if (editProfilePanel) {

          editProfilePanel.style.display =
            "block";

        }

        editMyProfileBtn.style.display =
          "none";


      } catch (error) {

        console.error(
          "Open edit profile error:",
          error
        );

      }

    }
  );

}


// ==================================================
// CANCEL EDIT
// ==================================================

if (cancelEditProfileBtn) {

  cancelEditProfileBtn.addEventListener(
    "click",
    () => {

      if (editProfilePanel) {

        editProfilePanel.style.display =
          "none";

      }

      if (editMyProfileBtn) {

        editMyProfileBtn.style.display =
          "block";

      }

    }
  );

}


// ==================================================
// SAVE PROFILE
// ==================================================

if (saveProfileBtn) {

  saveProfileBtn.addEventListener(
    "click",
    async () => {

      if (!auth.currentUser) {

        alert(
          "Please log in first."
        );

        return;

      }


      try {

        const username =
          document.getElementById(
            "editProfileUsername"
          ).value.trim();

        const name =
          document.getElementById(
            "editProfileName"
          ).value.trim();

        const dob =
          document.getElementById(
            "editProfileDob"
          ).value;

        const countryIso =
          document.getElementById("editProfileNationality").value;

        const gender =
          document.getElementById(
            "editProfileGender"
          ).value;

        const phoneRaw =
          document.getElementById("editProfilePhone").value.trim();
        const phoneDial =
          document.getElementById("editProfilePhoneDial").value;

        // ======================
        // CHECK EVERYTHING IS REAL
        // ======================
        const nameCheck = validateName(name);
        if (!nameCheck.ok) { alert(nameCheck.error); return; }

        const dobCheck = validateDob(dob);
        if (!dobCheck.ok) { alert(dobCheck.error); return; }

        const countryObj = countryByIso(countryIso);
        if (!countryObj) { alert("Please choose your country."); return; }

        if (!gender) { alert("Please choose your gender."); return; }

        const phoneCheck = validatePhone(phoneDial, phoneRaw);
        if (!phoneCheck.ok) { alert(phoneCheck.error); return; }


        // ======================
        // UPDATE FIREBASE
        // ======================

        await updateDoc(
          doc(
            db,
            "users",
            auth.currentUser.uid
          ),
          {

            username:
              username,

            name:
              nameCheck.value,
            dob:
              dob,
            country:
              countryObj.name,
            countryCode:
              countryObj.iso,
            nationality:
              countryObj.name,
            gender:
              gender,
            phone:
              phoneCheck.e164,
            phoneCountry:
              phoneCheck.iso
          }
        );


        // ======================
        // REFRESH PROFILE
        // ======================

        await loadMyProfilePopover();


        // ======================
        // CLOSE EDIT PANEL
        // ======================

        if (editProfilePanel) {

          editProfilePanel.style.display =
            "none";

        }

        if (editMyProfileBtn) {

          editMyProfileBtn.style.display =
            "block";

        }


        // ======================
        // UPDATE MAIN USERNAME
        // ======================

        const usernameDisplay =
          document.getElementById(
            "username"
          );

        if (usernameDisplay) {

          usernameDisplay.textContent =
            name ||
            username ||
            "User";

        }


        alert(
          "Profile updated successfully!"
        );


      } catch (error) {

        console.error(
          "Save profile error:",
          error
        );

        alert(
          "Could not update profile: " +
          error.message
        );

      }

    }
  );

}
        // ==================================================
// LOAD MY PROFILE PICTURE
// ==================================================

async function loadMyProfilePicture() {

  if (!auth.currentUser) {
    return;
  }

  try {

    const userRef = doc(
      db,
      "users",
      auth.currentUser.uid
    );

    const userSnap =
      await getDoc(userRef);

    if (!userSnap.exists()) {
      return;
    }

    const userData =
      userSnap.data();

    const photoURL =
      userData.photoURL ||
      "images/default-profile.png";


    // ======================
    // MAIN PROFILE PICTURE
    // ======================

    const profilePic =
      document.getElementById(
        "profilePic"
      );

    if (profilePic) {

      profilePic.src =
        photoURL;

    }


    // ======================
    // PROFILE POPOVER PHOTO
    // ======================

    const popoverPhoto =
      document.getElementById(
        "myProfilePopoverPhoto"
      );

    if (popoverPhoto) {

      popoverPhoto.src =
        photoURL;

    }

  } catch (error) {

    console.error(
      "Load profile picture error:",
      error
    );

  }

}
// ==================================================
// CHANGE PROFILE PHOTO FROM PHONE
// ==================================================

const changeMyProfilePhotoBtn =
  document.getElementById(
    "changeMyProfilePhotoBtn"
  );

const imageInput =
  document.getElementById(
    "imageInput"
  );


if (
  changeMyProfilePhotoBtn &&
  imageInput
) {

  changeMyProfilePhotoBtn.addEventListener(
    "click",
    () => {

      imageInput.click();

    }
  );


  imageInput.addEventListener(
    "change",
    async () => {

      if (!auth.currentUser) {

        alert(
          "Please log in first."
        );

        return;

      }


      const file =
        imageInput.files[0];


      if (!file) {
        return;
      }


      // ======================
      // CHECK IMAGE
      // ======================

      if (!file.type.startsWith("image/")) {

        alert(
          "Please choose an image."
        );

        imageInput.value = "";

        return;

      }


      try {

        changeMyProfilePhotoBtn.textContent =
          "⏳ Processing...";

        changeMyProfilePhotoBtn.disabled =
          true;


        // ======================
        // CREATE IMAGE
        // ======================

        const image =
          new Image();

        const reader =
          new FileReader();


        reader.onload =
          async function () {

            image.onload =
              async function () {

                // ======================
                // RESIZE IMAGE
                // ======================

                const maxSize = 500;

                let width =
                  image.width;

                let height =
                  image.height;


                if (
                  width > maxSize ||
                  height > maxSize
                ) {

                  if (
                    width > height
                  ) {

                    height =
                      Math.round(
                        height *
                        maxSize /
                        width
                      );

                    width =
                      maxSize;

                  } else {

                    width =
                      Math.round(
                        width *
                        maxSize /
                        height
                      );

                    height =
                      maxSize;

                  }

                }


                // ======================
                // CANVAS
                // ======================

                const canvas =
                  document.createElement(
                    "canvas"
                  );

                canvas.width =
                  width;

                canvas.height =
                  height;


                const context =
                  canvas.getContext(
                    "2d"
                  );


                context.drawImage(
                  image,
                  0,
                  0,
                  width,
                  height
                );


                // ======================
                // COMPRESS IMAGE
                // ======================

                const photoURL =
                  canvas.toDataURL(
                    "image/jpeg",
                    0.75
                  );


                // ======================
                // SAVE TO FIRESTORE
                // ======================

                await updateDoc(
                  doc(
                    db,
                    "users",
                    auth.currentUser.uid
                  ),
                  {
                    photoURL:
                      photoURL
                  }
                );


                // ======================
                // UPDATE MAIN PHOTO
                // ======================

                const profilePic =
                  document.getElementById(
                    "profilePic"
                  );


                if (profilePic) {

                  profilePic.src =
                    photoURL;

                }


                // ======================
                // UPDATE POPOVER PHOTO
                // ======================

                const popoverPhoto =
                  document.getElementById(
                    "myProfilePopoverPhoto"
                  );


                if (popoverPhoto) {

                  popoverPhoto.src =
                    photoURL;

                }


                // ======================
                // REFRESH PROFILE
                // ======================

                await loadMyProfilePopover();


                alert(
                  "Profile picture updated successfully!"
                );


                changeMyProfilePhotoBtn.textContent =
                  "📷 Change Photo";

                changeMyProfilePhotoBtn.disabled =
                  false;

                imageInput.value =
                  "";

              };


            image.onerror =
              function () {

                throw new Error(
                  "Could not process the image."
                );

              };


            image.src =
              reader.result;

          };


        reader.readAsDataURL(
          file
        );


      } catch (error) {

        console.error(
          "Profile photo error:",
          error
        );


        alert(
          "Could not update profile picture: " +
          error.message
        );


        changeMyProfilePhotoBtn.textContent =
          "📷 Change Photo";

        changeMyProfilePhotoBtn.disabled =
          false;

        imageInput.value =
          "";

      }

    }
  );

}
// ======================
// SIDEBAR MENU
// ======================

const sidebar =
  document.getElementById("sidebar");

const sidebarMenuBtn =
  document.getElementById("sidebarMenuBtn");

const sidebarOverlay =
  document.getElementById("sidebarOverlay");


// ======================
// OPEN SIDEBAR
// ======================

function openSidebar() {

  if (sidebar) {
    sidebar.classList.add("sidebar-open");
  }

  if (sidebarOverlay) {
    sidebarOverlay.classList.add("active");
  }

}


// ======================
// CLOSE SIDEBAR
// ======================

function closeSidebar() {

  if (sidebar) {
    sidebar.classList.remove("sidebar-open");
  }

  if (sidebarOverlay) {
    sidebarOverlay.classList.remove("active");
  }

}


// ======================
// MENU BUTTON
// ======================

if (sidebarMenuBtn) {

  sidebarMenuBtn.addEventListener(
    "click",
    () => {

      if (
        sidebar &&
        sidebar.classList.contains(
          "sidebar-open"
        )
      ) {

        closeSidebar();

      } else {

        openSidebar();

      }

    }
  );

}


// ======================
// CLICK OUTSIDE
// ======================

if (sidebarOverlay) {

  sidebarOverlay.addEventListener(
    "click",
    closeSidebar
  );

}
// =====================================
// RIGHT SIDEBAR FEATURES
// =====================================

const rightProfileBtn =
  document.getElementById("rightProfileBtn");

const rightSettingsBtn =
  document.getElementById("rightSettingsBtn");

const rightPrivacyBtn =
  document.getElementById("rightPrivacyBtn");

const rightNotificationsBtn =
  document.getElementById("rightNotificationsBtn");

const rightHelpBtn =
  document.getElementById("rightHelpBtn");

const rightDeleteAccountBtn =
  document.getElementById("rightDeleteAccountBtn");


// =====================================
// PROFILE
// =====================================

if (rightProfileBtn) {

  rightProfileBtn.addEventListener(
    "click",
    () => {

      /*
       * You already have your
       * profile-popover.
       *
       * We will connect it here.
       */

      const profilePopover =
        document.querySelector(
          ".profile-popover"
        );

      if (profilePopover) {

        profilePopover.classList.toggle(
          "show"
        );

      }

    }
  );

}
// =====================================
// SETTINGS POPOVER
// =====================================

const settingsPopover =
  document.getElementById(
    "settingsPopover"
  );

const settingsCloseBtn =
  document.getElementById(
    "settingsCloseBtn"
  );


if (rightSettingsBtn) {

  rightSettingsBtn.addEventListener(
    "click",
    () => {

      if (!settingsPopover) {
        return;
      }

      settingsPopover.classList.add(
        "show"
      );

    }
  );

}


if (settingsCloseBtn) {

  settingsCloseBtn.addEventListener(
    "click",
    () => {

      settingsPopover.classList.remove(
        "show"
      );

    }
  );

}
// =====================================
// PRIVACY
// =====================================

if (rightPrivacyBtn) {

  rightPrivacyBtn.addEventListener(
    "click",
    () => {

      alert("Privacy settings coming next.");

    }
  );

}
// =====================================
// 
// =====================================
// SETTINGS → NOTIFICATIONS
// =====================================

const settingsNotificationsBtn =
  document.getElementById(
    "settingsNotificationsBtn"
  );

const notificationsPopover =
  document.getElementById(
    "notificationsPopover"
  );


if (
  settingsNotificationsBtn &&
  notificationsPopover
) {

  settingsNotificationsBtn.addEventListener(
    "click",
    () => {

      notificationsPopover.classList.add(
        "show"
      );

    }
  );

}
// =====================================
// CLOSE NOTIFICATIONS
// =====================================

const notificationsCloseBtn =
  document.getElementById(
    "notificationsCloseBtn"
  );

if (notificationsCloseBtn) {

  notificationsCloseBtn.addEventListener(
    "click",
    () => {

      const notificationsPopover =
        document.getElementById(
          "notificationsPopover"
        );

      if (notificationsPopover) {

        notificationsPopover.classList.remove(
          "show"
        );

      }

    }
  );

}
// =====================================
// HELP
// =====================================

if (rightHelpBtn) {

  rightHelpBtn.addEventListener(
    "click",
    () => {

      alert("Help & Support coming next.");

    }
  );

}
// =====================================
// DELETE ACCOUNT
// =====================================

if (rightDeleteAccountBtn) {

  rightDeleteAccountBtn.addEventListener(
    "click",
    () => {

      const deletePopover =
        document.getElementById(
          "deleteAccountPopover"
        );

      if (deletePopover) {

        deletePopover.classList.add(
          "show"
        );

      }

    }
  );

}
// =====================================
// CLOSE DELETE ACCOUNT POPOVER
// =====================================

const deleteAccountCloseBtn =
  document.getElementById(
    "deleteAccountCloseBtn"
  );

const cancelDeleteAccountBtn =
  document.getElementById(
    "cancelDeleteAccountBtn"
  );


function closeDeleteAccountPopover() {

  const deletePopover =
    document.getElementById(
      "deleteAccountPopover"
    );

  if (deletePopover) {

    deletePopover.classList.remove(
      "show"
    );

  }

}


if (deleteAccountCloseBtn) {

  deleteAccountCloseBtn.addEventListener(
    "click",
    closeDeleteAccountPopover
  );

}


if (cancelDeleteAccountBtn) {

  cancelDeleteAccountBtn.addEventListener(
    "click",
    closeDeleteAccountPopover
  );

}
// =====================================
// CONFIRM DELETE ACCOUNT
// =====================================

const confirmDeleteAccountBtn =
  document.getElementById(
    "confirmDeleteAccountBtn"
  );

if (confirmDeleteAccountBtn) {

  confirmDeleteAccountBtn.addEventListener(
    "click",
    async () => {

      const user = auth.currentUser;

      if (!user) {

        alert("Please log in first.");

        return;

      }

      try {

        confirmDeleteAccountBtn.disabled = true;

        confirmDeleteAccountBtn.textContent =
          "Deleting...";


        // Get the user's Firebase ID token
        const idToken =
          await user.getIdToken();


        // Send deletion request to Vercel
        const response =
          await fetch(
            "/api/delete-account",
            {
              method: "POST",

              headers: {
                "Authorization":
                  `Bearer ${idToken}`,

                "Content-Type":
                  "application/json"
              }
            }
          );


        const result =
          await response.json();


        if (!response.ok) {

          throw new Error(
            result.message ||
            "Account deletion failed."
          );

        }


        alert(
          "Your account has been deleted."
        );


        window.location.href =
          "index.html";


      } catch (error) {

        console.error(
          "Delete account error:",
          error
        );


        confirmDeleteAccountBtn.disabled =
          false;

        confirmDeleteAccountBtn.textContent =
          "Delete Account";


        alert(
          error.message ||
          "Could not delete your account. Please try again."
        );

      }

    }
  );

}
// =====================================
// SETTINGS → PRIVACY
// =====================================

const settingsPrivacyBtn =
  document.getElementById(
    "settingsPrivacyBtn"
  );

const privacyPopover =
  document.getElementById(
    "privacyPopover"
  );


if (
  settingsPrivacyBtn &&
  privacyPopover
) {

  settingsPrivacyBtn.addEventListener(
    "click",
    () => {

      privacyPopover.classList.add(
        "show"
      );

    }
  );

}


// =====================================
// CLOSE PRIVACY
// =====================================

const privacyCloseBtn =
  document.getElementById(
    "privacyCloseBtn"
  );


if (privacyCloseBtn) {

  privacyCloseBtn.addEventListener(
    "click",
    () => {

      const privacyPopover =
        document.getElementById(
          "privacyPopover"
        );

      if (privacyPopover) {

        privacyPopover.classList.remove(
          "show"
        );

      }

    }
  );

}
// =====================================
// SETTINGS → ACCOUNT
// =====================================

const settingsAccountBtn =
  document.getElementById(
    "settingsAccountBtn"
  );

const accountPopover =
  document.getElementById(
    "accountPopover"
  );

const accountCloseBtn =
  document.getElementById(
    "accountCloseBtn"
  );


if (
  settingsAccountBtn &&
  accountPopover
) {

  settingsAccountBtn.addEventListener(
    "click",
    () => {

      // Close Settings
      const settingsPopover =
        document.getElementById(
          "settingsPopover"
        );

      if (settingsPopover) {

        settingsPopover.classList.remove(
          "show"
        );

      }

      // Open Account
      accountPopover.classList.add(
        "show"
      );

    }
  );

}


// =====================================
// CLOSE ACCOUNT POPOVER
// =====================================

if (
  accountCloseBtn &&
  accountPopover
) {

  accountCloseBtn.addEventListener(
    "click",
    () => {

      accountPopover.classList.remove(
        "show"
      );

    }
  );

}
// =====================================
// SETTINGS → APPEARANCE
// =====================================

const settingsAppearanceBtn =
  document.getElementById(
    "settingsAppearanceBtn"
  );

const appearancePopover =
  document.getElementById(
    "appearancePopover"
  );

const appearanceCloseBtn =
  document.getElementById(
    "appearanceCloseBtn"
  );


if (
  settingsAppearanceBtn &&
  appearancePopover
) {

  settingsAppearanceBtn.addEventListener(
    "click",
    () => {

      // Close Settings
      const settingsPopover =
        document.getElementById(
          "settingsPopover"
        );

      if (settingsPopover) {

        settingsPopover.classList.remove(
          "show"
        );

      }

      // Open Appearance
      appearancePopover.classList.add(
        "show"
      );

    }
  );

}


// =====================================
// CLOSE APPEARANCE
// =====================================

if (
  appearanceCloseBtn &&
  appearancePopover
) {

  appearanceCloseBtn.addEventListener(
    "click",
    () => {

      appearancePopover.classList.remove(
        "show"
      );

    }
  );

}
// =====================================
// APPEARANCE → DARK MODE
// =====================================

const appearanceDarkModeBtn =
  document.getElementById(
    "appearanceDarkModeBtn"
  );


if (appearanceDarkModeBtn) {

  appearanceDarkModeBtn.addEventListener(
    "click",
    () => {

      // Use your existing dark mode button
      const darkModeBtn =
        document.getElementById(
          "darkModeBtn"
        );

      if (darkModeBtn) {

        darkModeBtn.click();

      }

      // Keep Appearance open
      // so the user can choose another option

    }
  );

}
// =====================================
// APPEARANCE → LIGHT MODE
// =====================================

const appearanceLightModeBtn =
  document.getElementById(
    "appearanceLightModeBtn"
  );


if (appearanceLightModeBtn) {

  appearanceLightModeBtn.addEventListener(
    "click",
    () => {

      // Check if dark mode is currently active
      if (
        document.body.classList.contains(
          "dark-mode"
        )
      ) {

        const darkModeBtn =
          document.getElementById(
            "darkModeBtn"
          );

        if (darkModeBtn) {

          darkModeBtn.click();

        }

      }

    }
  );

}
// =====================================
// APPEARANCE → SYSTEM DEFAULT
// =====================================

const appearanceSystemBtn =
  document.getElementById(
    "appearanceSystemBtn"
  );


if (appearanceSystemBtn) {

  appearanceSystemBtn.addEventListener(
    "click",
    () => {

      const prefersDark =
        window.matchMedia(
          "(prefers-color-scheme: dark)"
        ).matches;


      if (prefersDark) {

        // Turn dark mode ON
        if (
          !document.body.classList.contains(
            "dark-mode"
          )
        ) {

          const darkModeBtn =
            document.getElementById(
              "darkModeBtn"
            );

          if (darkModeBtn) {

            darkModeBtn.click();

          }

        }

      } else {

        // Turn dark mode OFF
        if (
          document.body.classList.contains(
            "dark-mode"
          )
        ) {

          const darkModeBtn =
            document.getElementById(
              "darkModeBtn"
            );

          if (darkModeBtn) {

            darkModeBtn.click();

          }

        }

      }

    }
  );

}
// =====================================
// APPEARANCE → TEXT SIZE
// =====================================

const appearanceTextSizeBtn =
  document.getElementById(
    "appearanceTextSizeBtn"
  );

const textSizePopover =
  document.getElementById(
    "textSizePopover"
  );

const textSizeCloseBtn =
  document.getElementById(
    "textSizeCloseBtn"
  );


// =====================================
// OPEN TEXT SIZE
// =====================================

if (
  appearanceTextSizeBtn &&
  textSizePopover
) {

  appearanceTextSizeBtn.addEventListener(
    "click",
    () => {

      // Close Appearance
      if (appearancePopover) {

        appearancePopover.classList.remove(
          "show"
        );

      }

      // Open Text Size
      textSizePopover.classList.add(
        "show"
      );

    }
  );

}


// =====================================
// CLOSE TEXT SIZE
// =====================================

if (
  textSizeCloseBtn &&
  textSizePopover
) {

  textSizeCloseBtn.addEventListener(
    "click",
    () => {

      textSizePopover.classList.remove(
        "show"
      );

    }
  );

}
// =====================================
// TEXT SIZE OPTIONS
// =====================================

const textSmallBtn =
  document.getElementById(
    "textSmallBtn"
  );

const textNormalBtn =
  document.getElementById(
    "textNormalBtn"
  );

const textLargeBtn =
  document.getElementById(
    "textLargeBtn"
  );


// =====================================
// CHANGE TEXT SIZE
// =====================================

function setTextSize(size) {

  document.body.classList.remove(
    "text-size-small",
    "text-size-normal",
    "text-size-large"
  );

  document.body.classList.add(
    "text-size-" + size
  );

}


// =====================================
// SMALL
// =====================================

if (textSmallBtn) {

  textSmallBtn.addEventListener(
    "click",
    () => {

      setTextSize("small");

    }
  );

}


// =====================================
// NORMAL
// =====================================

if (textNormalBtn) {

  textNormalBtn.addEventListener(
    "click",
    () => {

      setTextSize("normal");

    }
  );

}


// =====================================
// LARGE
// =====================================

if (textLargeBtn) {

  textLargeBtn.addEventListener(
    "click",
    () => {

      setTextSize("large");

    }
  );

}
// =====================================
// APPEARANCE → ANIMATIONS
// =====================================

const appearanceAnimationBtn =
  document.getElementById(
    "appearanceAnimationBtn"
  );

const animationPopover =
  document.getElementById(
    "animationPopover"
  );

const animationCloseBtn =
  document.getElementById(
    "animationCloseBtn"
  );


// =====================================
// OPEN ANIMATIONS
// =====================================

if (
  appearanceAnimationBtn &&
  animationPopover
) {

  appearanceAnimationBtn.addEventListener(
    "click",
    () => {

      // Close Appearance
      if (appearancePopover) {

        appearancePopover.classList.remove(
          "show"
        );

      }

      // Open Animations
      animationPopover.classList.add(
        "show"
      );

    }
  );

}


// =====================================
// CLOSE ANIMATIONS
// =====================================

if (
  animationCloseBtn &&
  animationPopover
) {

  animationCloseBtn.addEventListener(
    "click",
    () => {

      animationPopover.classList.remove(
        "show"
      );

    }
  );

}
// =====================================
// ANIMATIONS ON / OFF
// =====================================

const animationsOnBtn =
  document.getElementById(
    "animationsOnBtn"
  );

const animationsOffBtn =
  document.getElementById(
    "animationsOffBtn"
  );


// =====================================
// ANIMATIONS ON
// =====================================

if (animationsOnBtn) {

  animationsOnBtn.addEventListener(
    "click",
    () => {

      document.body.classList.remove(
        "animations-off"
      );

    }
  );

}


// =====================================
// ANIMATIONS OFF
// =====================================

if (animationsOffBtn) {

  animationsOffBtn.addEventListener(
    "click",
    () => {

      document.body.classList.add(
        "animations-off"
      );

    }
  );

}
// =====================================
// PRIVACY → ONLINE STATUS
// SAFE VERSION
// =====================================

(function () {

  const onlineBtn =
    document.getElementById(
      "onlineStatusPrivacyBtn"
    );

  const onlinePopover =
    document.getElementById(
      "onlineStatusPopover"
    );

  const closeBtn =
    document.getElementById(
      "onlineStatusCloseBtn"
    );

  const privacy =
    document.getElementById(
      "privacyPopover"
    );


  // OPEN ONLINE STATUS

  if (
    onlineBtn &&
    onlinePopover
  ) {

    onlineBtn.addEventListener(
      "click",
      function () {

        if (privacy) {

          privacy.classList.remove(
            "show"
          );

        }

        onlinePopover.classList.add(
          "show"
        );

      }
    );

  }


  // CLOSE ONLINE STATUS

  if (
    closeBtn &&
    onlinePopover
  ) {

    closeBtn.addEventListener(
      "click",
      function () {

        onlinePopover.classList.remove(
          "show"
        );

      }
    );

  }

})();
// =====================================
// ONLINE STATUS OPTIONS
// =====================================

(function () {

  const everyoneBtn =
    document.getElementById(
      "onlineEveryoneBtn"
    );

  const friendsBtn =
    document.getElementById(
      "onlineFriendsBtn"
    );

  const nobodyBtn =
    document.getElementById(
      "onlineNobodyBtn"
    );


  function selectOnlineStatus(
    selectedBtn
  ) {

    const buttons = [
      everyoneBtn,
      friendsBtn,
      nobodyBtn
    ];


    buttons.forEach(
      function (button) {

        if (!button) {
          return;
        }

        button.classList.remove(
          "selected"
        );

        const check =
          button.querySelector(
            ".privacy-check"
          );

        if (check) {
          check.remove();
        }

      }
    );


    if (selectedBtn) {

      selectedBtn.classList.add(
        "selected"
      );


      const check =
        document.createElement(
          "span"
        );

      check.className =
        "privacy-check";

      check.textContent =
        "✓";

      selectedBtn.appendChild(
        check
      );

    }

  }


  if (everyoneBtn) {

    everyoneBtn.addEventListener(
      "click",
      function () {

        selectOnlineStatus(
          everyoneBtn
        );

      }
    );

  }


  if (friendsBtn) {

    friendsBtn.addEventListener(
      "click",
      function () {

        selectOnlineStatus(
          friendsBtn
        );

      }
    );

  }


  if (nobodyBtn) {

    nobodyBtn.addEventListener(
      "click",
      function () {

        selectOnlineStatus(
          nobodyBtn
        );

      }
    );

  }

})();
// =====================================
// SAVE ONLINE STATUS PRIVACY
// =====================================

(function () {

  async function saveOnlinePrivacy(
    setting
  ) {

    if (!auth.currentUser) {

      alert("Please log in first.");

      return;

    }


    try {

      await updateDoc(

        doc(
          db,
          "users",
          auth.currentUser.uid
        ),

        {
          onlineStatusPrivacy:
            setting
        }

      );


      console.log(
        "Online status privacy saved:",
        setting
      );

    } catch (error) {

      console.error(
        "Privacy save error:",
        error
      );

      alert(
        "Could not save privacy setting."
      );

    }

  }


  const everyone =
    document.getElementById(
      "onlineEveryoneBtn"
    );

  const friends =
    document.getElementById(
      "onlineFriendsBtn"
    );

  const nobody =
    document.getElementById(
      "onlineNobodyBtn"
    );


  if (everyone) {

    everyone.addEventListener(
      "click",
      function () {

        saveOnlinePrivacy(
          "everyone"
        );

      }
    );

  }


  if (friends) {

    friends.addEventListener(
      "click",
      function () {

        saveOnlinePrivacy(
          "friends"
        );

      }
    );

  }


  if (nobody) {

    nobody.addEventListener(
      "click",
      function () {

        saveOnlinePrivacy(
          "nobody"
        );

      }
    );

  }

})();
// =====================================
// LOAD ONLINE STATUS PRIVACY
// =====================================

(function () {

  async function loadOnlinePrivacy() {

    if (!auth.currentUser) {
      return;
    }


    try {

      const userRef =
        doc(
          db,
          "users",
          auth.currentUser.uid
        );


      const userSnap =
        await getDoc(userRef);


      if (!userSnap.exists()) {
        return;
      }


      const data =
        userSnap.data();


      const setting =
        data.onlineStatusPrivacy ||
        "everyone";


      const buttons = {

        everyone:
          document.getElementById(
            "onlineEveryoneBtn"
          ),

        friends:
          document.getElementById(
            "onlineFriendsBtn"
          ),

        nobody:
          document.getElementById(
            "onlineNobodyBtn"
          )

      };


      Object.values(buttons).forEach(
        function (button) {

          if (!button) {
            return;
          }

          button.classList.remove(
            "selected"
          );

          const check =
            button.querySelector(
              ".privacy-check"
            );

          if (check) {
            check.remove();
          }

        }
      );


      const selected =
        buttons[setting];


      if (selected) {

        selected.classList.add(
          "selected"
        );


        const check =
          document.createElement(
            "span"
          );

        check.className =
          "privacy-check";

        check.textContent =
          "✓";

        selected.appendChild(
          check
        );

      }


    } catch (error) {

      console.error(
        "Load privacy setting error:",
        error
      );

    }

  }


  const onlineStatusPrivacyBtn =
    document.getElementById(
      "onlineStatusPrivacyBtn"
    );


  if (onlineStatusPrivacyBtn) {

    onlineStatusPrivacyBtn.addEventListener(
      "click",
      function () {

        loadOnlinePrivacy();

      }
    );

  }

})();
// =====================================
// ACCOUNT → PROFILE VISIBILITY
// =====================================

(function () {

  const profileVisibilityBtn =
    document.getElementById(
      "profileVisibilityBtn"
    );

  const profileVisibilityPopover =
    document.getElementById(
      "profileVisibilityPopover"
    );

  const profileVisibilityCloseBtn =
    document.getElementById(
      "profileVisibilityCloseBtn"
    );


  // OPEN

  if (
    profileVisibilityBtn &&
    profileVisibilityPopover
  ) {

    profileVisibilityBtn.addEventListener(
      "click",
      function () {

        const accountPopover =
          document.getElementById(
            "accountPopover"
          );

        if (accountPopover) {

          accountPopover.classList.remove(
            "show"
          );

        }

        profileVisibilityPopover.classList.add(
          "show"
        );

      }
    );

  }


  // CLOSE

  if (
    profileVisibilityCloseBtn &&
    profileVisibilityPopover
  ) {

    profileVisibilityCloseBtn.addEventListener(
      "click",
      function () {

        profileVisibilityPopover.classList.remove(
          "show"
        );

      }
    );

  }

})();
// =====================================
// PROFILE VISIBILITY OPTIONS
// =====================================

(function () {

  const everyoneBtn =
    document.getElementById(
      "profileEveryoneBtn"
    );

  const friendsBtn =
    document.getElementById(
      "profileFriendsBtn"
    );

  const nobodyBtn =
    document.getElementById(
      "profileNobodyBtn"
    );


  function selectProfileVisibility(
    selectedBtn
  ) {

    const buttons = [
      everyoneBtn,
      friendsBtn,
      nobodyBtn
    ];


    buttons.forEach(
      function (button) {

        if (!button) {
          return;
        }

        button.classList.remove(
          "selected"
        );


        const check =
          button.querySelector(
            ".privacy-check"
          );

        if (check) {
          check.remove();
        }

      }
    );


    if (selectedBtn) {

      selectedBtn.classList.add(
        "selected"
      );


      const check =
        document.createElement(
          "span"
        );

      check.className =
        "privacy-check";

      check.textContent =
        "✓";

      selectedBtn.appendChild(
        check
      );

    }

  }


  if (everyoneBtn) {

    everyoneBtn.addEventListener(
      "click",
      function () {

        selectProfileVisibility(
          everyoneBtn
        );

      }
    );

  }


  if (friendsBtn) {

    friendsBtn.addEventListener(
      "click",
      function () {

        selectProfileVisibility(
          friendsBtn
        );

      }
    );

  }


  if (nobodyBtn) {

    nobodyBtn.addEventListener(
      "click",
      function () {

        selectProfileVisibility(
          nobodyBtn
        );

      }
    );

  }

})();
// =====================================
// SAVE PROFILE VISIBILITY
// =====================================

(function () {

  async function saveProfileVisibility(
    setting
  ) {

    if (!auth.currentUser) {

      alert("Please log in first.");

      return;

    }


    try {

      await updateDoc(

        doc(
          db,
          "users",
          auth.currentUser.uid
        ),

        {
          profileVisibility:
            setting
        }

      );


      console.log(
        "Profile visibility saved:",
        setting
      );

    } catch (error) {

      console.error(
        "Profile visibility save error:",
        error
      );

      alert(
        "Could not save profile visibility."
      );

    }

  }


  const everyone =
    document.getElementById(
      "profileEveryoneBtn"
    );

  const friends =
    document.getElementById(
      "profileFriendsBtn"
    );

  const nobody =
    document.getElementById(
      "profileNobodyBtn"
    );


  if (everyone) {

    everyone.addEventListener(
      "click",
      function () {

        saveProfileVisibility(
          "everyone"
        );

      }
    );

  }


  if (friends) {

    friends.addEventListener(
      "click",
      function () {

        saveProfileVisibility(
          "friends"
        );

      }
    );

  }


  if (nobody) {

    nobody.addEventListener(
      "click",
      function () {

        saveProfileVisibility(
          "nobody"
        );

      }
    );

  }

})();
// =====================================
// LOAD PROFILE VISIBILITY
// =====================================

(function () {

  async function loadProfileVisibility() {

    if (!auth.currentUser) {
      return;
    }


    try {

      const userRef =
        doc(
          db,
          "users",
          auth.currentUser.uid
        );


      const userSnap =
        await getDoc(userRef);


      if (!userSnap.exists()) {
        return;
      }


      const data =
        userSnap.data();


      const setting =
        data.profileVisibility ||
        "everyone";


      const buttons = {

        everyone:
          document.getElementById(
            "profileEveryoneBtn"
          ),

        friends:
          document.getElementById(
            "profileFriendsBtn"
          ),

        nobody:
          document.getElementById(
            "profileNobodyBtn"
          )

      };


      // Remove old selections

      Object.values(buttons).forEach(
        function (button) {

          if (!button) {
            return;
          }


          button.classList.remove(
            "selected"
          );


          const check =
            button.querySelector(
              ".privacy-check"
            );


          if (check) {
            check.remove();
          }

        }
      );


      // Select saved option

      const selected =
        buttons[setting];


      if (selected) {

        selected.classList.add(
          "selected"
        );


        const check =
          document.createElement(
            "span"
          );


        check.className =
          "privacy-check";


        check.textContent =
          "✓";


        selected.appendChild(
          check
        );

      }


    } catch (error) {

      console.error(
        "Load profile visibility error:",
        error
      );

    }

  }


  const profileVisibilityBtn =
    document.getElementById(
      "profileVisibilityBtn"
    );


  if (profileVisibilityBtn) {

    profileVisibilityBtn.addEventListener(
      "click",
      function () {

        loadProfileVisibility();

      }
    );

  }

})();
// =====================================
// PRIVACY → MESSAGE REQUESTS
// SAFE VERSION
// =====================================

(function () {

  const messageBtn =
    document.getElementById(
      "messagePrivacyBtn"
    );

  const messagePopover =
    document.getElementById(
      "messagePrivacyPopover"
    );

  const closeBtn =
    document.getElementById(
      "messagePrivacyCloseBtn"
    );


  // OPEN MESSAGE REQUESTS

  if (
    messageBtn &&
    messagePopover
  ) {

    messageBtn.addEventListener(
      "click",
      function () {

        const privacy =
          document.getElementById(
            "privacyPopover"
          );

        if (privacy) {

          privacy.classList.remove(
            "show"
          );

        }

        messagePopover.classList.add(
          "show"
        );

      }
    );

  }


  // CLOSE MESSAGE REQUESTS

  if (
    closeBtn &&
    messagePopover
  ) {

    closeBtn.addEventListener(
      "click",
      function () {

        messagePopover.classList.remove(
          "show"
        );

      }
    );

  }

})();
// =====================================
// MESSAGE REQUEST PRIVACY OPTIONS
// =====================================

(function () {

  const everyoneBtn =
    document.getElementById(
      "messageEveryoneBtn"
    );

  const friendsBtn =
    document.getElementById(
      "messageFriendsBtn"
    );

  const nobodyBtn =
    document.getElementById(
      "messageNobodyBtn"
    );


  function selectMessagePrivacy(
    selectedBtn
  ) {

    const buttons = [
      everyoneBtn,
      friendsBtn,
      nobodyBtn
    ];


    buttons.forEach(
      function (button) {

        if (!button) {
          return;
        }


        button.classList.remove(
          "selected"
        );


        const check =
          button.querySelector(
            ".privacy-check"
          );


        if (check) {
          check.remove();
        }

      }
    );


    if (selectedBtn) {

      selectedBtn.classList.add(
        "selected"
      );


      const check =
        document.createElement(
          "span"
        );


      check.className =
        "privacy-check";


      check.textContent =
        "✓";


      selectedBtn.appendChild(
        check
      );

    }

  }


  if (everyoneBtn) {

    everyoneBtn.addEventListener(
      "click",
      function () {

        selectMessagePrivacy(
          everyoneBtn
        );

      }
    );

  }


  if (friendsBtn) {

    friendsBtn.addEventListener(
      "click",
      function () {

        selectMessagePrivacy(
          friendsBtn
        );

      }
    );

  }


  if (nobodyBtn) {

    nobodyBtn.addEventListener(
      "click",
      function () {

        selectMessagePrivacy(
          nobodyBtn
        );

      }
    );

  }

})();
// =====================================
// SAVE MESSAGE REQUEST PRIVACY
// =====================================

(function () {

  async function saveMessagePrivacy(
    setting
  ) {

    if (!auth.currentUser) {

      alert("Please log in first.");

      return;

    }


    try {

      await updateDoc(

        doc(
          db,
          "users",
          auth.currentUser.uid
        ),

        {
          messageRequestPrivacy:
            setting
        }

      );


      console.log(
        "Message request privacy saved:",
        setting
      );

    } catch (error) {

      console.error(
        "Message request privacy error:",
        error
      );

      alert(
        "Could not save message request setting."
      );

    }

  }


  const everyone =
    document.getElementById(
      "messageEveryoneBtn"
    );

  const friends =
    document.getElementById(
      "messageFriendsBtn"
    );

  const nobody =
    document.getElementById(
      "messageNobodyBtn"
    );


  if (everyone) {

    everyone.addEventListener(
      "click",
      function () {

        saveMessagePrivacy(
          "everyone"
        );

      }
    );

  }


  if (friends) {

    friends.addEventListener(
      "click",
      function () {

        saveMessagePrivacy(
          "friends"
        );

      }
    );

  }


  if (nobody) {

    nobody.addEventListener(
      "click",
      function () {

        saveMessagePrivacy(
          "nobody"
        );

      }
    );

  }

})();
// =====================================
// LOAD MESSAGE REQUEST PRIVACY
// =====================================

(function () {

  async function loadMessagePrivacy() {

    if (!auth.currentUser) {
      return;
    }


    try {

      const userRef =
        doc(
          db,
          "users",
          auth.currentUser.uid
        );


      const userSnap =
        await getDoc(userRef);


      if (!userSnap.exists()) {
        return;
      }


      const data =
        userSnap.data();


      const setting =
        data.messageRequestPrivacy ||
        "everyone";


      const buttons = {

        everyone:
          document.getElementById(
            "messageEveryoneBtn"
          ),

        friends:
          document.getElementById(
            "messageFriendsBtn"
          ),

        nobody:
          document.getElementById(
            "messageNobodyBtn"
          )

      };


      // Remove existing selections

      Object.values(buttons).forEach(
        function (button) {

          if (!button) {
            return;
          }


          button.classList.remove(
            "selected"
          );


          const check =
            button.querySelector(
              ".privacy-check"
            );


          if (check) {
            check.remove();
          }

        }
      );


      // Select saved option

      const selected =
        buttons[setting];


      if (selected) {

        selected.classList.add(
          "selected"
        );


        const check =
          document.createElement(
            "span"
          );


        check.className =
          "privacy-check";


        check.textContent =
          "✓";


        selected.appendChild(
          check
        );

      }


    } catch (error) {

      console.error(
        "Load message privacy error:",
        error
      );

    }

  }


  const messagePrivacyBtn =
    document.getElementById(
      "messagePrivacyBtn"
    );


  if (messagePrivacyBtn) {

    messagePrivacyBtn.addEventListener(
      "click",
      function () {

        loadMessagePrivacy();

      }
    );

  }

})();
// =====================================
// PRIVACY → BLOCKED USERS
// SAFE VERSION
// =====================================

(function () {

  const blockedBtn =
    document.getElementById(
      "blockedUsersPrivacyBtn"
    ) ||
    document.getElementById(
      "blockedUsersBtn"
    );

  const blockedPopover =
    document.getElementById(
      "blockedUsersPopover"
    );

  const closeBtn =
    document.getElementById(
      "blockedUsersCloseBtn"
    );


  // OPEN BLOCKED USERS

  if (
    blockedBtn &&
    blockedPopover
  ) {

    blockedBtn.addEventListener(
      "click",
      function () {

        const privacy =
          document.getElementById(
            "privacyPopover"
          );

        if (privacy) {

          privacy.classList.remove(
            "show"
          );

        }

        blockedPopover.classList.add(
          "show"
        );

      }
    );

  }


  // CLOSE BLOCKED USERS

  if (
    closeBtn &&
    blockedPopover
  ) {

    closeBtn.addEventListener(
      "click",
      function () {

        blockedPopover.classList.remove(
          "show"
        );

      }
    );

  }

})();
// =====================================
// CHAT CUSTOMIZATION PANEL
// =====================================

const chatCustomizationBtn =
  document.getElementById(
    "chatCustomizationBtn"
  );

const chatCustomizationPanel =
  document.getElementById(
    "chatCustomizationPanel"
  );

const chatCustomizationCloseBtn =
  document.getElementById(
    "chatCustomizationCloseBtn"
  );


// =====================================
// OPEN CHAT CUSTOMIZATION
// =====================================

if (
  chatCustomizationBtn &&
  chatCustomizationPanel
) {

  chatCustomizationBtn.addEventListener(
    "click",
    function () {

      chatCustomizationPanel.classList.add(
        "show"
      );

    }
  );

}


// =====================================
// CLOSE CHAT CUSTOMIZATION
// =====================================

if (
  chatCustomizationCloseBtn &&
  chatCustomizationPanel
) {

  chatCustomizationCloseBtn.addEventListener(
    "click",
    function () {

      chatCustomizationPanel.classList.remove(
        "show"
      );

    }
  );

}
// =====================================
// CHAT THEME PANEL
// =====================================

const chatThemeOption =
  document.getElementById(
    "chatThemeOption"
  );

const chatThemePanel =
  document.getElementById(
    "chatThemePanel"
  );

const chatThemeCloseBtn =
  document.getElementById(
    "chatThemeCloseBtn"
  );


// OPEN

if (
  chatThemeOption &&
  chatThemePanel
) {

  chatThemeOption.addEventListener(
    "click",
    function () {

      chatThemePanel.classList.add(
        "show"
      );

    }
  );

}


// CLOSE

if (
  chatThemeCloseBtn &&
  chatThemePanel
) {

  chatThemeCloseBtn.addEventListener(
    "click",
    function () {

      chatThemePanel.classList.remove(
        "show"
      );

    }
  );

}
// =====================================
// CHAT THEME SYSTEM
// =====================================

const chatThemeButtons =
  document.querySelectorAll(
    ".chat-theme-option"
  );


// =====================================
// APPLY THEME
// =====================================

function applyChatTheme(theme) {

  // Remove previous themes

  document.body.classList.remove(
    "chat-theme-classic",
    "chat-theme-ocean",
    "chat-theme-galaxy",
    "chat-theme-sunset",
    "chat-theme-nature",
    "chat-theme-purple",
    "chat-theme-fire",
    "chat-theme-glass"
  );


  // Add selected theme

  document.body.classList.add(
    "chat-theme-" + theme
  );


  // Save theme

  localStorage.setItem(
    "friendszoneChatTheme",
    theme
  );

}


// =====================================
// SELECT THEME
// =====================================

chatThemeButtons.forEach(
  function (button) {

    button.addEventListener(
      "click",
      function () {

        const theme =
          button.dataset.theme;

        if (!theme) return;

        applyChatTheme(theme);

      }
    );

  }
);


// =====================================
// LOAD SAVED THEME
// =====================================

const savedChatTheme =
  localStorage.getItem(
    "friendszoneChatTheme"
  );


if (savedChatTheme) {

  applyChatTheme(
    savedChatTheme
  );

} else {

  applyChatTheme(
    "classic"
  );
}
// =====================================
// MESSAGE FONT PANEL
// =====================================

const messageFontOption =
  document.getElementById(
    "messageFontOption"
  );

const messageFontPanel =
  document.getElementById(
    "messageFontPanel"
  );

const messageFontCloseBtn =
  document.getElementById(
    "messageFontCloseBtn"
  );


// OPEN

if (
  messageFontOption &&
  messageFontPanel
) {

  messageFontOption.addEventListener(
    "click",
    function () {

      messageFontPanel.classList.add(
        "show"
      );

    }
  );

}


// CLOSE

if (
  messageFontCloseBtn &&
  messageFontPanel
) {

  messageFontCloseBtn.addEventListener(
    "click",
    function () {

      messageFontPanel.classList.remove(
        "show"
      );

    }
  );

}
// =====================================
// MESSAGE FONT SYSTEM
// =====================================

const messageFontButtons =
  document.querySelectorAll(
    ".message-font-option"
  );


// =====================================
// APPLY FONT TO ALL CHAT MESSAGES
// =====================================

function applyFriendsZoneMessageFont(font) {

  if (!font) {
    return;
  }


  // Save the choice

  localStorage.setItem(
    "friendszoneMessageFont",
    font
  );


  // Change existing messages

  const messages =
    document.querySelectorAll(
      "#messages .message"
    );


  messages.forEach(
    function (message) {

      message.style.setProperty(
        "font-family",
        font,
        "important"
      );


      // Also change everything
      // inside the message

      const children =
        message.querySelectorAll(
          "*"
        );


      children.forEach(
        function (child) {

          child.style.setProperty(
            "font-family",
            font,
            "important"
          );

        }
      );

    }
  );

}


// =====================================
// FONT BUTTONS
// =====================================

messageFontButtons.forEach(
  function (button) {

    button.addEventListener(
      "click",
      function () {

        const font =
          button.dataset.font;

        applyFriendsZoneMessageFont(
          font
        );

      }
    );

  }
);


// =====================================
// LOAD SAVED FONT
// =====================================

const savedFriendsZoneFont =
  localStorage.getItem(
    "friendszoneMessageFont"
  ) || "Arial";


applyFriendsZoneMessageFont(
  savedFriendsZoneFont
);

// =====================================
// SAVE SELECTED FONT
// =====================================

messageFontButtons.forEach(
  function (button) {

    button.addEventListener(
      "click",
      function () {

        const font =
          button.dataset.font;

        if (!font) {
          return;
        }


        localStorage.setItem(
          "friendszoneMessageFont",
          font
        );


        // Apply immediately to
        // messages already displayed

        const messages =
          document.querySelectorAll(
            "#messages .message"
          );


        messages.forEach(
          function (message) {

            message.style.fontFamily =
              font;

          }
        );

      }
    );

  }
);

// =====================================
// APPLY MESSAGE FONT
// =====================================

function applyMessageFont(font) {

  // Save the selected font
  localStorage.setItem(
    "friendszoneMessageFont",
    font
  );


  // Apply font to message areas
  document.documentElement.style.setProperty(
    "--friendszone-message-font",
    font
  );


  // Apply directly to common message elements
  const messages =
    document.querySelectorAll(
      ".message, .message-bubble, .chat-message, .sent, .received"
    );

  messages.forEach(
    function (message) {

      message.style.fontFamily =
        font;

    }
  );

}


// =====================================
// SELECT FONT
// =====================================

messageFontButtons.forEach(
  function (button) {

    button.addEventListener(
      "click",
      function () {

        const font =
          button.dataset.font;

        if (!font) return;

        applyMessageFont(font);

      }
    );

  }
);


// =====================================
// LOAD SAVED FONT
// =====================================

const savedMessageFont =
  localStorage.getItem(
    "friendszoneMessageFont"
  );


if (savedMessageFont) {

  applyMessageFont(
    savedMessageFont
  );

} else {

  applyMessageFont(
    "Arial"
  );

}
// =====================================
// NAME COLOR PANEL
// =====================================

const nameColorOption =
  document.getElementById(
    "nameColorOption"
  );

const nameColorPanel =
  document.getElementById(
    "nameColorPanel"
  );

const nameColorCloseBtn =
  document.getElementById(
    "nameColorCloseBtn"
  );


// OPEN

if (
  nameColorOption &&
  nameColorPanel
) {

  nameColorOption.addEventListener(
    "click",
    function () {

      nameColorPanel.classList.add(
        "show"
      );

    }
  );

}


// CLOSE

if (
  nameColorCloseBtn &&
  nameColorPanel
) {

  nameColorCloseBtn.addEventListener(
    "click",
    function () {

      nameColorPanel.classList.remove(
        "show"
      );

    }
  );

}
// =====================================
// NAME COLOR SYSTEM
// =====================================

const nameColorButtons =
  document.querySelectorAll(
    ".name-color-option"
  );


// =====================================
// APPLY NAME COLOR
// =====================================

function applyNameColor(color) {

  // Save selected color
  localStorage.setItem(
    "friendszoneNameColor",
    color
  );


  // Set CSS variable
  document.documentElement.style.setProperty(
    "--friendszone-name-color",
    color === "rainbow"
      ? "transparent"
      : color
  );


  // Apply to existing names
  const names =
    document.querySelectorAll(
      "#messages .message > b"
    );


  names.forEach(
    function (name) {

      if (color === "rainbow") {

        name.classList.add(
          "friendszone-rainbow-name"
        );

        name.style.color =
          "transparent";

        name.style.background =
          "linear-gradient(90deg, red, orange, green, blue, purple)";

        name.style.webkitBackgroundClip =
          "text";

        name.style.backgroundClip =
          "text";

      } else {

        name.classList.remove(
          "friendszone-rainbow-name"
        );

        name.style.background =
          "";

        name.style.webkitBackgroundClip =
          "";

        name.style.backgroundClip =
          "";

        name.style.color =
          color;

      }

    }
  );

}


// =====================================
// SELECT COLOR
// =====================================

nameColorButtons.forEach(
  function (button) {

    button.addEventListener(
      "click",
      function () {

        const color =
          button.dataset.nameColor;

        if (!color) return;

        applyNameColor(color);

      }
    );

  }
);


// =====================================
// LOAD SAVED COLOR
// =====================================

const savedNameColor =
  localStorage.getItem(
    "friendszoneNameColor"
  );


if (savedNameColor) {

  applyNameColor(
    savedNameColor
  );

} else {

  applyNameColor(
    "#2196F3"
  );

}
// =====================================
// MESSAGE BUBBLE PANEL
// =====================================

const bubbleStyleOption =
  document.getElementById(
    "bubbleStyleOption"
  );

const bubbleStylePanel =
  document.getElementById(
    "bubbleStylePanel"
  );

const bubbleStyleCloseBtn =
  document.getElementById(
    "bubbleStyleCloseBtn"
  );


// OPEN

if (
  bubbleStyleOption &&
  bubbleStylePanel
) {

  bubbleStyleOption.addEventListener(
    "click",
    function () {

      bubbleStylePanel.classList.add(
        "show"
      );

    }
  );

}


// CLOSE

if (
  bubbleStyleCloseBtn &&
  bubbleStylePanel
) {

  bubbleStyleCloseBtn.addEventListener(
    "click",
    function () {

      bubbleStylePanel.classList.remove(
        "show"
      );

    }
  );

}
// =====================================
// MESSAGE BUBBLE STYLE SYSTEM
// =====================================

const bubbleStyleButtons =
  document.querySelectorAll(
    ".bubble-style-option"
  );


// =====================================
// APPLY BUBBLE STYLE
// =====================================

function applyBubbleStyle(style) {

  if (!style) {
    return;
  }


  // Save choice

  localStorage.setItem(
    "friendszoneBubbleStyle",
    style
  );


  // Existing messages

  const messages =
    document.querySelectorAll(
      "#messages .message"
    );


  messages.forEach(
    function (message) {

      message.classList.remove(
        "bubble-classic-active",
        "bubble-soft-active",
        "bubble-square-active",
        "bubble-glass-active",
        "bubble-modern-active"
      );


      message.classList.add(
        "bubble-" +
        style +
        "-active"
      );

    }
  );

}


// =====================================
// BUTTONS
// =====================================

bubbleStyleButtons.forEach(
  function (button) {

    button.addEventListener(
      "click",
      function () {

        const style =
          button.dataset.bubbleStyle;

        applyBubbleStyle(style);

      }
    );

  }
);


// =====================================
// LOAD SAVED STYLE
// =====================================

const savedBubbleStyle =
  localStorage.getItem(
    "friendszoneBubbleStyle"
  ) || "classic";


applyBubbleStyle(
  savedBubbleStyle
);
// =====================================
// MESSAGE EFFECTS PANEL
// =====================================

const messageEffectsOption =
  document.getElementById(
    "messageEffectsOption"
  );

const messageEffectsPanel =
  document.getElementById(
    "messageEffectsPanel"
  );

const messageEffectsCloseBtn =
  document.getElementById(
    "messageEffectsCloseBtn"
  );


// OPEN

if (
  messageEffectsOption &&
  messageEffectsPanel
) {

  messageEffectsOption.addEventListener(
    "click",
    function () {

      messageEffectsPanel.classList.add(
        "show"
      );

    }
  );

}


// CLOSE

if (
  messageEffectsCloseBtn &&
  messageEffectsPanel
) {

  messageEffectsCloseBtn.addEventListener(
    "click",
    function () {

      messageEffectsPanel.classList.remove(
        "show"
      );

    }
  );
}
// =====================================
// MESSAGE EFFECT SYSTEM
// =====================================

const messageEffectButtons =
  document.querySelectorAll(
    ".message-effects-option"
  );


// =====================================
// APPLY EFFECT TO EXISTING MESSAGES
// =====================================

function applyMessageEffect(effect) {

  if (!effect) {
    return;
  }


  // Save selection

  localStorage.setItem(
    "friendszoneMessageEffect",
    effect
  );


  // Existing messages

  const messages =
    document.querySelectorAll(
      "#messages .message"
    );


  messages.forEach(
    function (message) {

      message.classList.remove(
        "message-effect-none",
        "message-effect-fade",
        "message-effect-slide",
        "message-effect-pop",
        "message-effect-bounce"
      );


      message.classList.add(
        "message-effect-" +
        effect
      );

    }
  );

}


// =====================================
// EFFECT BUTTONS
// =====================================

messageEffectButtons.forEach(
  function (button) {

    button.addEventListener(
      "click",
      function () {

        const effect =
          button.dataset.messageEffect;

        applyMessageEffect(
          effect
        );

      }
    );

  }
);


// =====================================
// LOAD SAVED EFFECT
// =====================================

const savedMessageEffect =
  localStorage.getItem(
    "friendszoneMessageEffect"
  ) || "none";


applyMessageEffect(
  savedMessageEffect
);
// =====================================
// CHAT BACKGROUND PANEL
// =====================================

const chatBackgroundOption =
  document.getElementById(
    "chatBackgroundOption"
  );

const chatBackgroundPanel =
  document.getElementById(
    "chatBackgroundPanel"
  );

const chatBackgroundCloseBtn =
  document.getElementById(
    "chatBackgroundCloseBtn"
  );


// OPEN

if (
  chatBackgroundOption &&
  chatBackgroundPanel
) {

  chatBackgroundOption.addEventListener(
    "click",
    function () {

      chatBackgroundPanel.classList.add(
        "show"
      );

    }
  );

}


// CLOSE

if (
  chatBackgroundCloseBtn &&
  chatBackgroundPanel
) {

  chatBackgroundCloseBtn.addEventListener(
    "click",
    function () {

      chatBackgroundPanel.classList.remove(
        "show"
      );

    }
  );

}
// =====================================
// CHAT BACKGROUND SYSTEM
// =====================================

const chatBackgroundButtons =
  document.querySelectorAll(
    ".chat-background-option"
  );


// =====================================
// APPLY CHAT BACKGROUND
// =====================================

function applyChatBackground(background) {

  if (!background) {
    return;
  }


  // Save choice

  localStorage.setItem(
    "friendszoneChatBackground",
    background
  );


  // Find chat area

  const chatArea =
    document.querySelector(
      ".chat-area"
    ) ||
    document.querySelector(
      "#chatArea"
    ) ||
    document.querySelector(
      ".chat-container"
    );


  if (!chatArea) {

    console.warn(
      "Chat area not found."
    );

    return;

  }


  // Remove previous classes

  chatArea.classList.remove(
    "chat-bg-default",
    "chat-bg-gradient",
    "chat-bg-ocean",
    "chat-bg-space",
    "chat-bg-nature",
    "chat-bg-pink",
    "chat-bg-clean"
  );


  // Add selected class

  chatArea.classList.add(
    "chat-bg-" +
    background
  );

}


// =====================================
// BACKGROUND BUTTONS
// =====================================

chatBackgroundButtons.forEach(
  function (button) {

    button.addEventListener(
      "click",
      function () {

        const background =
          button.dataset.chatBackground;

        applyChatBackground(
          background
        );

      }
    );

  }
);


// =====================================
// LOAD SAVED BACKGROUND
// =====================================

const savedChatBackground =
  localStorage.getItem(
    "friendszoneChatBackground"
  ) || "default";


applyChatBackground(
  savedChatBackground
);
// =====================================
// BUBBLE COLORS PANEL
// =====================================

const bubbleColorsOption =
  document.getElementById(
    "bubbleColorsOption"
  );

const bubbleColorsPanel =
  document.getElementById(
    "bubbleColorsPanel"
  );

const bubbleColorsCloseBtn =
  document.getElementById(
    "bubbleColorsCloseBtn"
  );


if (
  bubbleColorsOption &&
  bubbleColorsPanel
) {

  bubbleColorsOption.addEventListener(
    "click",
    function () {

      bubbleColorsPanel.classList.add(
        "show"
      );

    }
  );

}


if (
  bubbleColorsCloseBtn &&
  bubbleColorsPanel
) {

  bubbleColorsCloseBtn.addEventListener(
    "click",
    function () {

      bubbleColorsPanel.classList.remove(
        "show"
      );

    }
  );

}
// =====================================
// BUBBLE COLORS — APPLY + SAVE
// =====================================

function applySentBubbleColor(color) {

  if (!color) {
    return;
  }

  document
    .querySelectorAll(".message.sent")
    .forEach((bubble) => {

      bubble.style.setProperty(
        "background",
        color,
        "important"
      );

    });

}

function applyReceivedBubbleColor(color) {

  if (!color) {
    return;
  }

  document
    .querySelectorAll(".message.received")
    .forEach((bubble) => {

      bubble.style.setProperty(
        "background",
        color,
        "important"
      );

    });

}

function markSelectedBubbleColor(
  selector,
  attribute,
  color
) {

  document
    .querySelectorAll(selector)
    .forEach((button) => {

      button.classList.toggle(
        "selected",
        button.getAttribute(attribute) === color
      );

    });

}

document
  .querySelectorAll("[data-sent-color]")
  .forEach((button) => {

    button.addEventListener(
      "click",
      () => {

        const color =
          button.getAttribute(
            "data-sent-color"
          );

        localStorage.setItem(
          "friendszoneSentBubbleColor",
          color
        );

        applySentBubbleColor(color);

        markSelectedBubbleColor(
          "[data-sent-color]",
          "data-sent-color",
          color
        );

      }
    );

  });

document
  .querySelectorAll("[data-received-color]")
  .forEach((button) => {

    button.addEventListener(
      "click",
      () => {

        const color =
          button.getAttribute(
            "data-received-color"
          );

        localStorage.setItem(
          "friendszoneReceivedBubbleColor",
          color
        );

        applyReceivedBubbleColor(color);

        markSelectedBubbleColor(
          "[data-received-color]",
          "data-received-color",
          color
        );

      }
    );

  });

markSelectedBubbleColor(
  "[data-sent-color]",
  "data-sent-color",
  localStorage.getItem(
    "friendszoneSentBubbleColor"
  ) || "#25D366"
);

markSelectedBubbleColor(
  "[data-received-color]",
  "data-received-color",
  localStorage.getItem(
    "friendszoneReceivedBubbleColor"
  ) || "#ffffff"
);

// =====================================
// RESET CHAT CUSTOMIZATION
// =====================================

const resetChatCustomization =
  document.getElementById(
    "resetChatCustomization"
  );


if (resetChatCustomization) {

  resetChatCustomization.addEventListener(
    "click",
    function () {

      const confirmReset =
        confirm(
          "Reset all chat customization settings?"
        );


      if (!confirmReset) {
        return;
      }


      // =================================
      // REMOVE SAVED SETTINGS
      // =================================

      localStorage.removeItem(
        "friendszoneMessageFont"
      );

      localStorage.removeItem(
        "friendszoneBubbleStyle"
      );

      localStorage.removeItem(
        "friendszoneMessageEffect"
      );

      localStorage.removeItem(
        "friendszoneChatBackground"
      );

      localStorage.removeItem(
        "friendszoneSentBubbleColor"
      );

      localStorage.removeItem(
        "friendszoneReceivedBubbleColor"
      );


      // =================================
      // DEFAULT VALUES
      // =================================

      const defaultFont =
        "Arial";

      const defaultBubble =
        "classic";

      const defaultEffect =
        "none";

      const defaultBackground =
        "default";

      const defaultSentColor =
        "#25D366";

      const defaultReceivedColor =
        "#ffffff";


      // =================================
      // APPLY DEFAULT FONT
      // =================================

      applyFriendsZoneMessageFont(
        defaultFont
      );


      // =================================
      // APPLY DEFAULT BUBBLE
      // =================================

      applyBubbleStyle(
        defaultBubble
      );


      // =================================
      // APPLY DEFAULT EFFECT
      // =================================

      applyMessageEffect(
        defaultEffect
      );


      // =================================
      // APPLY DEFAULT BACKGROUND
      // =================================

      applyChatBackground(
        defaultBackground
      );


      // =================================
      // APPLY DEFAULT COLORS
      // =================================

      applySentBubbleColor(
        defaultSentColor
      );


      applyReceivedBubbleColor(
        defaultReceivedColor
      );


      // =================================
      // CLOSE CUSTOMIZATION PANEL
      // =================================

      const panel =
        document.getElementById(
          "chatCustomizationPanel"
        );


      if (panel) {

        panel.classList.remove(
          "show"
        );

      }


      alert(
        "Chat customization has been reset."
      );

    }
  );

}

// ==================================================
// ANNOUNCEMENT ROOM
// ==================================================

const rightAnnouncementBtn =
  document.getElementById(
    "rightAnnouncementBtn"
  );

const announcementModal =
  document.getElementById(
    "announcementModal"
  );

const closeAnnouncementRoomPopover =
  document.getElementById(
    "closeAnnouncementRoomPopover"
  );


// ==================================================
// OPEN ANNOUNCEMENT ROOM
// ==================================================

if (
  rightAnnouncementBtn &&
  announcementModal
) {

  rightAnnouncementBtn.addEventListener(
    "click",
    (event) => {

      event.preventDefault();

      event.stopPropagation();

      announcementModal.classList.add(
        "show"
      );
      fzEnsureAnnouncements();

    }
  );

}


// ==================================================
// CLOSE WITH X
// ==================================================

if (
  closeAnnouncementRoomPopover &&
  announcementModal
) {

  closeAnnouncementRoomPopover.addEventListener(
    "click",
    (event) => {

      event.preventDefault();

      event.stopPropagation();

      announcementModal.classList.remove(
        "show"
      );

    }
  );

}


// ==================================================
// CLOSE BY CLICKING DARK BACKGROUND
// ==================================================

if (announcementModal) {

  announcementModal.addEventListener(
    "click",
    (event) => {

      if (
        event.target ===
        announcementModal
      ) {

        announcementModal.classList.remove(
          "show"
        );

      }

    }
  );

}
// ==================================================
// CREATE ANNOUNCEMENT MODAL
// ==================================================

const createAnnouncementBtn =
  document.getElementById(
    "createAnnouncementBtn"
  );

const createAnnouncementModal =
  document.getElementById(
    "createAnnouncementModal"
  );

const closeCreateAnnouncementModal =
  document.getElementById(
    "closeCreateAnnouncementModal"
  );


// ==================================================
// OPEN CREATE ANNOUNCEMENT
// ==================================================

if (
  createAnnouncementBtn &&
  createAnnouncementModal
) {

  createAnnouncementBtn.addEventListener(
    "click",
    (event) => {

      event.preventDefault();

      event.stopPropagation();

      createAnnouncementModal.classList.add(
        "show"
      );

    }
  );

}


// ==================================================
// CLOSE CREATE ANNOUNCEMENT
// ==================================================

if (
  closeCreateAnnouncementModal &&
  createAnnouncementModal
) {

  closeCreateAnnouncementModal.addEventListener(
    "click",
    (event) => {

      event.preventDefault();

      event.stopPropagation();

      createAnnouncementModal.classList.remove(
        "show"
      );

    }
  );

}


// ==================================================
// CLOSE BY CLICKING OUTSIDE
// ==================================================

if (createAnnouncementModal) {

  createAnnouncementModal.addEventListener(
    "click",
    (event) => {

      if (
        event.target ===
        createAnnouncementModal
      ) {

        createAnnouncementModal.classList.remove(
          "show"
        );

      }

    }
  );

}
// ==================================================
// ANNOUNCEMENT IMAGE PREVIEW
// ==================================================

const announcementImageInput =
  document.getElementById(
    "announcementImageInput"
  );

const announcementImagePreview =
  document.getElementById(
    "announcementImagePreview"
  );


if (announcementImageInput) {

  announcementImageInput.addEventListener(
    "change",
    () => {

      const file =
        announcementImageInput.files[0];


      if (!file) {

        announcementImagePreview.src = "";

        announcementImagePreview.style.display =
          "none";

        return;

      }


      // Only allow images

      if (
        !file.type.startsWith(
          "image/"
        )
      ) {

        alert(
          "Please select an image."
        );

        announcementImageInput.value = "";

        return;

      }


      const reader =
        new FileReader();


      reader.onload = (event) => {

        announcementImagePreview.src =
          event.target.result;

        announcementImagePreview.style.display =
          "block";

      };


      reader.readAsDataURL(
        file
      );

    }
  );

}
// ==================================================
// PUBLISH ANNOUNCEMENT
// ==================================================

const publishAnnouncementBtn =
  document.getElementById(
    "publishAnnouncementBtn"
  );

const announcementTitleInput =
  document.getElementById(
    "announcementTitleInput"
  );

const announcementMessageInput =
  document.getElementById(
    "announcementMessageInput"
  );

const announcementPriorityInput =
  document.getElementById(
    "announcementPriorityInput"
  );


if (publishAnnouncementBtn) {

  publishAnnouncementBtn.addEventListener(
    "click",
    async () => {
      // ======================
      // LOGIN CHECK
      // ======================

      if (!auth.currentUser) {

        alert(
          "Please log in first."
        );

        return;

      }


      // ======================
      // GET VALUES
      // ======================

      const title =
        announcementTitleInput
          ? announcementTitleInput.value.trim()
          : "";

      const message =
        announcementMessageInput
          ? announcementMessageInput.value.trim()
          : "";

      const priority =
        announcementPriorityInput
          ? announcementPriorityInput.value
          : "normal";


      // ======================
      // VALIDATION
      // ======================

      if (!title) {

        alert(
          "Please enter an announcement title."
        );

        return;

      }


      if (!message) {

        alert(
          "Please write your announcement."
        );

        return;

      }


      try {

        publishAnnouncementBtn.disabled =
          true;

        publishAnnouncementBtn.textContent =
          "Publishing...";

        // ======================
        // PROCESS IMAGE (inside try so errors are shown)
        // ======================

let imageData = "";

if (
  announcementImageInput &&
  announcementImageInput.files.length > 0
) {

  const file =
    announcementImageInput.files[0];

  if (!file.type.startsWith("image/")) {

    alert("Please select an image file.");

    return;
  }


  imageData = await new Promise(
    (resolve, reject) => {

      const reader = new FileReader();

      reader.onload = () => {

        const img = new Image();

        img.onload = () => {

          const maxWidth = 1000;
          const maxHeight = 1000;

          let width = img.width;
          let height = img.height;


          // Resize large images

          if (width > maxWidth) {

            height =
              height *
              (maxWidth / width);

            width = maxWidth;
          }


          if (height > maxHeight) {

            width =
              width *
              (maxHeight / height);

            height = maxHeight;
          }


          const canvas =
            document.createElement("canvas");

          canvas.width =
            Math.round(width);

          canvas.height =
            Math.round(height);


          const ctx =
            canvas.getContext("2d");

          ctx.drawImage(
            img,
            0,
            0,
            canvas.width,
            canvas.height
          );


          // Compress image

          const compressedImage =
            canvas.toDataURL(
              "image/jpeg",
              0.75
            );


          // Prevent extremely large data

          if (
            compressedImage.length >
            750000
          ) {

            reject(
              new Error(
                "Image is still too large. Please choose a smaller image."
              )
            );

            return;
          }


          resolve(compressedImage);

        };


        img.onerror = () => {

          reject(
            new Error(
              "Could not process the image."
            )
          );

        };


        img.src =
          reader.result;

      };


      reader.onerror = () => {

        reject(
          new Error(
            "Could not read image."
          )
        );

      };


      reader.readAsDataURL(file);

    }
  );
}




        // ======================
        // SAVE TO FIRESTORE
        // ======================

        await addDoc(
          collection(
            db,
            "announcements"
          ),
          {

            title:
              title,

            message:
              message,

            priority:
              priority,

            imageData:
              imageData,

            senderId:
              auth.currentUser.uid,

            senderName:
              currentUserName,

            timestamp:
              serverTimestamp()

          }
        );


        // ======================
        // CLEAR FORM
        // ======================

        announcementTitleInput.value =
          "";

        announcementMessageInput.value =
          "";

        announcementPriorityInput.value =
          "normal";

        if (announcementImageInput) {
          announcementImageInput.value = "";
        }

        if (announcementImagePreview) {
          announcementImagePreview.src = "";
          announcementImagePreview.style.display = "none";
        }


        // ======================
        // CLOSE FORM
        // ======================

        if (createAnnouncementModal) {

          createAnnouncementModal.classList.remove(
            "show"
          );

        }


        alert(
          "Announcement published successfully!"
        );


      } catch (error) {

        console.error(
          "Publish announcement error:",
          error
        );

        alert(
          "Failed to publish announcement: " +
          error.message
        );

      } finally {

        publishAnnouncementBtn.disabled =
          false;

        publishAnnouncementBtn.textContent =
          "📢 Publish Announcement";

      }

    }
  );

}
// ==================================================
// LOAD ANNOUNCEMENTS
// ==================================================

let unsubscribeAnnouncements = null;


function loadAnnouncements() {

  const announcementList =
    document.getElementById(
      "announcementList"
    );


  if (!announcementList) {
    return;
  }


  // ======================
  // STOP OLD LISTENER
  // ======================

  if (unsubscribeAnnouncements) {

    unsubscribeAnnouncements();

    unsubscribeAnnouncements = null;

  }


  // ======================
  // ANNOUNCEMENTS QUERY
  // ======================

  const announcementsRef =
    collection(
      db,
      "announcements"
    );


  const announcementsQuery =
    query(
      announcementsRef,
      orderBy(
        "timestamp",
        "desc"
      ),
      limit(30)
    );


  // ======================
  // LISTEN FOR CHANGES
  // ======================

  unsubscribeAnnouncements =
    onSnapshot(
      announcementsQuery,
      (snapshot) => {

        announcementList.innerHTML =
          "";


        // ======================
        // EMPTY
        // ======================

        if (
          snapshot.empty
        ) {

          announcementList.innerHTML = `
            <div class="announcement-empty">
              📢 No announcements yet.
            </div>
          `;

          return;

        }


        // ======================
        // DISPLAY
        // ======================

        snapshot.forEach(
          (docSnap) => {

            const data =
              docSnap.data();
const announcementImage =
  data.imageURL ||
  data.imageData ||
  data.image ||
  "";

            const item =
              document.createElement(
                "div"
              );


            item.className =
              "announcement-item";


            // ======================
            // PRIORITY
            // ======================

            let priorityIcon =
              "🟢";

            if (
              data.priority ===
              "important"
            ) {

              priorityIcon =
                "🟡";

            }

            if (
              data.priority ===
              "urgent"
            ) {

              priorityIcon =
                "🚨";

            }


            // ======================
            // TIME
            // ======================

            let time =
              "";

            if (
              data.timestamp
            ) {

              time =
                data.timestamp
                  .toDate()
                  .toLocaleString();

            }


            // ======================
            // HTML
            // ======================

            item.innerHTML = `

              <div class="announcement-item-header">

                <strong>
                  ${priorityIcon}
                  ${escapeHTML(
                    data.title ||
                    "Announcement"
                  )}
                </strong>

              </div>


              <div class="announcement-item-message">

                ${linkifyHTML(
                  data.message ||
                  ""
                )}

              </div>
${
  announcementImage
    ? `
      <div class="announcement-image-container">
        <img
          src="${escapeHTML(announcementImage)}"
          class="announcement-item-image"
          alt="Announcement image"
          loading="lazy"
        >
      </div>
    `
    : ""
}

              <div class="announcement-item-footer">

                <img class="fz-av fz-av-sm" data-fz-uid="${escapeHTML(data.senderId || "")}" data-fz-name="${escapeHTML(data.senderName || "")}" src="${fzLetterAvatar(data.senderName)}" alt="">
                ${escapeHTML(
                  data.senderName ||
                  "User"
                )}

                •
                ${escapeHTML(
                  time
                )}

              </div>

            `;


            announcementList.appendChild(
              item
            );
            fzHydrateAvatars(item);

          }
        );

      },
      (error) => {

        console.error(
          "Load announcements error:",
          error
        );

      }
    );

}
// ==================================================
// NEWS ROOM
// ==================================================

const rightNewsBtn =
  document.getElementById("rightNewsBtn");

const newsRoomPopover =
  document.getElementById("newsRoomPopover");

const closeNewsRoomPopover =
  document.getElementById("closeNewsRoomPopover");


if (
  rightNewsBtn &&
  newsRoomPopover
) {

  rightNewsBtn.addEventListener(
    "click",
    () => {

      newsRoomPopover.classList.add(
        "show"
      );
      fzEnsureNewsRoom();

    }
  );

}


if (
  closeNewsRoomPopover &&
  newsRoomPopover
) {

  closeNewsRoomPopover.addEventListener(
    "click",
    () => {

      newsRoomPopover.classList.remove(
        "show"
      );

    }
  );

}
// ==================================================
// SHARE BREAKING NEWS POPOVER
// ==================================================

const createBreakingNewsBtn =
  document.getElementById(
    "createBreakingNewsBtn"
  );
const breakingNewsPopover =
  document.getElementById(
    "breakingNewsPopover"
  );

const closeBreakingNewsPopover =
  document.getElementById(
    "closeBreakingNewsPopover"
  );

const cancelBreakingNewsBtn =
  document.getElementById(
    "cancelBreakingNewsBtn"
  );


// ======================
// OPEN
// ======================

if (
  createBreakingNewsBtn &&
  breakingNewsPopover
) {

  createBreakingNewsBtn.addEventListener(
    "click",
    () => {

      breakingNewsPopover.classList.add(
        "show"
      );

    }
  );

}


// ======================
// CLOSE
// ======================

function closeBreakingNews() {

  if (breakingNewsPopover) {

    breakingNewsPopover.classList.remove(
      "show"
    );

  }

}


// ======================
// CLOSE BUTTON
// ======================

if (
  closeBreakingNewsPopover
) {

  closeBreakingNewsPopover.addEventListener(
    "click",
    closeBreakingNews
  );

}


// ======================
// CANCEL BUTTON
// ======================

if (
  cancelBreakingNewsBtn
) {

  cancelBreakingNewsBtn.addEventListener(
    "click",
    closeBreakingNews
  );

}
// ==================================================
// PUBLISH BREAKING NEWS
// ==================================================

const publishBreakingNewsBtn =
  document.getElementById(
    "publishBreakingNewsBtn"
  );

const breakingNewsTitle =
  document.getElementById(
    "breakingNewsTitle"
  );

const breakingNewsText =
  document.getElementById(
    "breakingNewsText"
  );

const breakingNewsLocation =
  document.getElementById(
    "breakingNewsLocation"
  );


if (publishBreakingNewsBtn) {

  publishBreakingNewsBtn.addEventListener(
    "click",
    async () => {

      // ======================
      // LOGIN CHECK
      // ======================

      if (!auth.currentUser) {

        alert(
          "Please log in first."
        );

        return;

      }


      // ======================
      // GET VALUES
      // ======================

      const title =
        breakingNewsTitle
          ? breakingNewsTitle.value.trim()
          : "";

      const text =
        breakingNewsText
          ? breakingNewsText.value.trim()
          : "";

      const location =
        breakingNewsLocation
          ? breakingNewsLocation.value.trim()
          : "";


      // ======================
      // VALIDATION
      // ======================

      if (!title) {

        alert(
          "Please enter a news headline."
        );

        return;

      }


      if (!text) {

        alert(
          "Please write the news."
        );

        return;

      }


      try {

        publishBreakingNewsBtn.disabled =
          true;

        publishBreakingNewsBtn.textContent =
          "Publishing...";


        // ======================
        // SAVE NEWS
        // ======================
        await addDoc(
  collection(
    db,
    "news"
  ),
  {

    title:
      title,

    text:
      text,

    location:
      location || "",

    senderId:
      auth.currentUser.uid,

    senderName:
      currentUserName,

    timestamp:
      serverTimestamp(),

    type:
      "breaking",

    approved:
      true,

    imageData:
      breakingNewsImageData || ""

  }
);
        // ======================
        // CLEAR FORM
        // ======================

        if (breakingNewsTitle) {

          breakingNewsTitle.value =
            "";

        }


        if (breakingNewsText) {

          breakingNewsText.value =
            "";

        }


        if (breakingNewsLocation) {

          breakingNewsLocation.value =
            "";

        }

// ======================
// CLEAR IMAGE
// ======================

breakingNewsImageData = "";

if (breakingNewsImageInput) {
  breakingNewsImageInput.value = "";
}

if (breakingNewsImagePreview) {
  breakingNewsImagePreview.src = "";
  breakingNewsImagePreview.style.display = "none";
}
        // ======================
        // CLOSE FORM
        // ======================

        closeBreakingNews();


        alert(
          "🚨 Breaking news published!"
        );


      } catch (error) {

        console.error(
          "Publish news error:",
          error
        );

        alert(
          "Failed to publish news: " +
          error.message
        );

      } finally {

        publishBreakingNewsBtn.disabled =
          false;

        publishBreakingNewsBtn.textContent =
          "🚨 Publish News";

      }

    }
  );

}
// ==================================================
// LOAD NEWS ROOM
// ==================================================

let unsubscribeNewsRoom = null;


function loadNewsRoom() {

  const newsList =
    document.getElementById(
      "newsList"
    );

  if (!newsList) {

    console.error(
      "❌ newsList was not found."
    );

    return;

  }


  // ======================
  // STOP OLD LISTENER
  // ======================

  if (unsubscribeNewsRoom) {

    unsubscribeNewsRoom();

    unsubscribeNewsRoom = null;

  }


  console.log(
    "📰 Starting News Room listener..."
  );


  // ======================
  // NEWS COLLECTION
  // ======================

  const newsRef =
    collection(
      db,
      "news"
    );


  // ======================
  // LISTEN FOR NEWS
  // ======================

  unsubscribeNewsRoom =
    onSnapshot(
      query(newsRef, orderBy("timestamp", "desc"), limit(30)),

      (snapshot) => {

        console.log(
          "📰 News documents:",
          snapshot.size
        );


        newsList.innerHTML = "";


        // ======================
        // NO NEWS
        // ======================

        if (snapshot.empty) {

          newsList.innerHTML = `

            <div class="news-empty">

              📰 No news yet.

            </div>

          `;

          return;

        }


        // ======================
        // CONVERT DOCUMENTS
        // ======================

        const newsItems =
          [];


        snapshot.forEach(
          (newsDoc) => {

            const news =
              newsDoc.data();


            newsItems.push({

              id:
                newsDoc.id,

              ...news

            });

          }
        );


        // ======================
        // SORT NEWEST FIRST
        // ======================

        newsItems.sort(
          (a, b) => {

            const timeA =
              a.timestamp &&
              a.timestamp.toMillis
                ? a.timestamp.toMillis()
                : 0;


            const timeB =
              b.timestamp &&
              b.timestamp.toMillis
                ? b.timestamp.toMillis()
                : 0;


            return timeB - timeA;

          }
        );


        // ======================
        // DISPLAY
        // ======================

        newsItems.forEach(
          (news) => {

            const article =
              document.createElement(
                "div"
              );


            article.className =
              "news-item";


            let newsTime =
              "Just now";


            if (
              news.timestamp &&
              news.timestamp.toDate
            ) {

              newsTime =
                news.timestamp
                  .toDate()
                  .toLocaleString(
                    [],
                    {
                      dateStyle:
                        "medium",

                      timeStyle:
                        "short"
                    }
                  );

            }


            article.innerHTML = `

              <div class="news-item-breaking">
                🚨 BREAKING NEWS
              </div>


              <h3 class="news-item-title">

                ${escapeHTML(
                  news.title ||
                  "Untitled News"
                )}

              </h3>

${
  news.imageData
    ? `
      <img
        class="news-item-image"
        src="${news.imageData}"
        alt="News photo"
      >
    `
    : ""
}
              <p class="news-item-text">

                ${linkifyHTML(
                  news.text ||
                  ""
                )}

              </p>


              ${
                news.location
                  ? `

                    <div class="news-item-location">

                      📍
                      ${escapeHTML(
                        news.location
                      )}

                    </div>

                  `
                  : ""
              }


              <div class="news-item-meta">

                <img class="fz-av fz-av-sm" data-fz-uid="${escapeHTML(news.senderId || "")}" data-fz-name="${escapeHTML(news.senderName || "")}" src="${fzLetterAvatar(news.senderName)}" alt="">
                ${escapeHTML(
                  news.senderName ||
                  "Unknown"
                )}

                <span>

                  ${escapeHTML(
                    newsTime
                  )}

                </span>

              </div>

            `;


            newsList.appendChild(
              article
            );
            fzHydrateAvatars(article);

          }
        );

      },

      (error) => {

        console.error(
          "❌ News Room listener error:",
          error
        );


        newsList.innerHTML = `

          <div class="news-empty">

            ❌ Unable to load news.

            <br><br>

            ${escapeHTML(
              error.message ||
              "Unknown error"
            )}

          </div>

        `;

      }

    );

}

// ==================================================
// START NEWS LISTENER AFTER LOGIN
// ==================================================

// (the News Room now loads the first time it is opened)
console.log("📰 NEWS ROOM CODE LOADED");
// ==================================================
// BREAKING NEWS IMAGE
// ==================================================

const breakingNewsImageInput =
  document.getElementById(
    "breakingNewsImageInput"
  );

const breakingNewsImagePreview =
  document.getElementById(
    "breakingNewsImagePreview"
  );

let breakingNewsImageData = "";


// ======================
// SELECT IMAGE
// ======================

if (breakingNewsImageInput) {

  breakingNewsImageInput.addEventListener(
    "change",
    () => {

      const file =
        breakingNewsImageInput.files[0];

      if (!file) {
        return;
      }


      // ======================
      // CHECK IMAGE
      // ======================

      if (
        !file.type.startsWith(
          "image/"
        )
      ) {

        alert(
          "Please choose an image."
        );

        breakingNewsImageInput.value =
          "";

        return;

      }


      // ======================
      // SIZE CHECK
      // ======================

      if (
        file.size >
        3 * 1024 * 1024
      ) {

        alert(
          "Please choose an image smaller than 3 MB."
        );

        breakingNewsImageInput.value =
          "";

        return;

      }


      // ======================
      // READ IMAGE
      // ======================

      const reader =
        new FileReader();


      reader.onload =
        (event) => {

          const image =
            new Image();


          image.onload =
            () => {

              // ======================
              // CREATE CANVAS
              // ======================

              const canvas =
                document.createElement(
                  "canvas"
                );


              const maxWidth =
                900;


              let width =
                image.width;

              let height =
                image.height;


              // ======================
              // RESIZE
              // ======================

              if (
                width >
                maxWidth
              ) {

                height =
                  height *
                  (
                    maxWidth /
                    width
                  );

                width =
                  maxWidth;

              }


              canvas.width =
                width;

              canvas.height =
                height;


              const context =
                canvas.getContext(
                  "2d"
                );


              context.drawImage(
                image,
                0,
                0,
                width,
                height
              );


              // ======================
              // COMPRESS
              // ======================

              breakingNewsImageData =
                canvas.toDataURL(
                  "image/jpeg",
                  0.75
                );


              // ======================
              // PREVIEW
              // ======================

              if (
                breakingNewsImagePreview
              ) {

                breakingNewsImagePreview.src =
                  breakingNewsImageData;

                breakingNewsImagePreview.style.display =
                  "block";

              }

            };


          image.src =
            event.target.result;

        };


      reader.readAsDataURL(
        file
      );

    }
  );

}
// ==============================
// PHOTO VIEWER
// ==============================

const photoViewer =
  document.getElementById("photoViewer");

const photoViewerImage =
  document.getElementById("photoViewerImage");

const closePhotoViewer =
  document.getElementById("closePhotoViewer");


// ==============================
// OPEN PHOTO
// ==============================

function openPhotoViewer(imageURL) {

  if (!photoViewer || !photoViewerImage) {
    return;
  }

  photoViewerImage.src = imageURL;

  photoViewer.classList.add("show");

}


// ==============================
// CLOSE PHOTO
// ==============================

function closePhoto() {

  if (!photoViewer || !photoViewerImage) {
    return;
  }

  photoViewer.classList.remove("show");

  photoViewerImage.src = "";

}


// ==============================
// CLOSE BUTTON
// ==============================

if (closePhotoViewer) {

  closePhotoViewer.addEventListener(
    "click",
    closePhoto
  );

}


// ==============================
// CLICK OUTSIDE PHOTO
// ==============================

if (photoViewer) {

  photoViewer.addEventListener(
    "click",
    function (event) {

      if (
        event.target === photoViewer
      ) {

        closePhoto();

      }

    }
  );

}


// ==============================5
// CLICK PHO3drf4r5TO
// ==============================

if (photoViewerImage) {

  photoViewerImage.addEventListener(
    "click",
    closePhoto
  );

}
// ==========================================
// OPEN FRIENDSZONE LIVE ROOM
// ==========================================

document.addEventListener("DOMContentLoaded", () => {

  const liveRoomBtn =
    document.getElementById("liveRoomBtn");

  if (!liveRoomBtn) {
    console.log("Live Room button not found");
    return;
  }

  liveRoomBtn.addEventListener("click", (event) => {

    event.preventDefault();

    console.log("Live Room button clicked");

    window.location.href = "./live-room.html";

  });

});
const testNotificationBtn =
  document.getElementById("testNotificationBtn");

if (testNotificationBtn) {

  testNotificationBtn.addEventListener("click", async () => {

    if (!auth.currentUser) {
      alert("Please log in first.");
      return;
    }

    try {

      const response = await fetch(
        "/api/send-notification",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
            "Authorization":
              "Bearer " + await auth.currentUser.getIdToken()
          },

          body: JSON.stringify({
            receiverId: auth.currentUser.uid,

            title: "FriendsZone Chat City",

            body: "🎉 Your push notification is working!",

            data: {
              type: "test"
            }
          })
        }
      );

      const result = await response.json();

      console.log("Notification result:", result);

      if (result.success) {

        alert("✅ Notification sent!");

      } else {

        alert(
          "❌ Notification failed: " +
          (result.error || "Unknown error")
        );

      }

    } catch (error) {

      console.error(
        "Notification test error:",
        error
      );

      alert(
        "❌ Error: " +
        error.message
      );
    }

  });

}
// ==================================================
// ACCOUNT INFORMATION
// ==================================================

const accountInfoBtn = document.getElementById("accountInfoBtn");
const accountInfoModal = document.getElementById("accountInfoModal");
const accountInfoCloseBtn = document.getElementById("accountInfoCloseBtn");

if (accountInfoBtn && accountInfoModal) {

  accountInfoBtn.addEventListener("click", async () => {

    if (!auth.currentUser) {
      alert("Please log in first.");
      return;
    }

    accountInfoModal.classList.add("show");

    try {

      const userRef = doc(
        db,
        "users",
        auth.currentUser.uid
      );

      const userSnap = await getDoc(userRef);

      if (!userSnap.exists()) {
        alert("Account information could not be found.");
        return;
      }

      const data = userSnap.data();

      const photo =
        data.photoURL ||
        data.profilePicture ||
        data.photo ||
        "images/default-profile.png";

      document.getElementById("accountInfoPhoto").src = photo;

      document.getElementById("accountInfoName").textContent =
        data.name || auth.currentUser.displayName || "Not set";

      document.getElementById("accountInfoUsername").textContent =
        data.username || "Not set";

      document.getElementById("accountInfoEmail").textContent =
        data.email || auth.currentUser.email || "Not set";

      document.getElementById("accountInfoAge").textContent =
        (ageFromDob(data.dob) ?? data.age ?? "") || "Not set";

      document.getElementById("accountInfoNationality").textContent =
        countryLabel(data) || "Not set";

      document.getElementById("accountInfoLikes").textContent =
        data.likesCount ?? data.likes ?? 0;

      document.getElementById("accountInfoFriends").textContent =
        await getRealFriendsCount(
          auth.currentUser.uid,
          data.friendsCount ?? data.friends ?? 0
        );

    } catch (error) {

      console.error(
        "Account information error:",
        error
      );

      alert(
        "Could not load account information: " +
        error.message
      );
    }
  });
}


// Close Account Information

if (accountInfoCloseBtn && accountInfoModal) {

  accountInfoCloseBtn.addEventListener(
    "click",
    () => {
      accountInfoModal.classList.remove("show");
    }
  );
}


// Close when clicking outside

if (accountInfoModal) {

  accountInfoModal.addEventListener(
    "click",
    (event) => {

      if (event.target === accountInfoModal) {
        accountInfoModal.classList.remove("show");
      }

    }
  );
}
// ==================================================
// EDIT ACCOUNT
// ==================================================

const editAccountBtn = document.getElementById("editAccountBtn");
const editAccountModal = document.getElementById("editAccountModal");
const editAccountCloseBtn = document.getElementById("editAccountCloseBtn");

const editAccountName = document.getElementById("editAccountName");
const editAccountUsername = document.getElementById("editAccountUsername");
const editAccountAge = document.getElementById("editAccountAge");
const editAccountNationality = document.getElementById("editAccountNationality");

const editAccountPhoto = document.getElementById("editAccountPhoto");
const editAccountPhotoInput = document.getElementById("editAccountPhotoInput");

const saveAccountChangesBtn =
  document.getElementById("saveAccountChangesBtn");

let editAccountPhotoData = "";


// Open Edit Account

if (editAccountBtn && editAccountModal) {

  editAccountBtn.addEventListener("click", async () => {

    if (!auth.currentUser) {
      alert("Please log in first.");
      return;
    }

    editAccountModal.classList.add("show");

    try {

      const userRef = doc(
        db,
        "users",
        auth.currentUser.uid
      );

      const userSnap = await getDoc(userRef);

      if (!userSnap.exists()) {
        alert("Account information could not be found.");
        return;
      }

      const data = userSnap.data();

      editAccountName.value =
        data.name || "";

      editAccountUsername.value =
        data.username || "";

      editAccountAge.value =
        data.age || "";

      fillCountrySelect(editAccountNationality, countryIsoOf(data), "Select your country");

      editAccountPhotoData =
        data.photoURL ||
        data.profilePicture ||
        data.photo ||
        "images/default-profile.png";

      editAccountPhoto.src =
        editAccountPhotoData;

    } catch (error) {

      console.error(
        "Load edit account error:",
        error
      );

      alert(
        "Could not load account: " +
        error.message
      );
    }
  });
}


// Choose new profile picture

if (editAccountPhotoInput) {

  editAccountPhotoInput.addEventListener(
    "change",
    () => {

      const file =
        editAccountPhotoInput.files[0];

      if (!file) return;

      if (!file.type.startsWith("image/")) {

        alert("Please select an image.");

        editAccountPhotoInput.value = "";

        return;
      }

      if (file.size > 800 * 1024) {

        alert(
          "Please choose an image smaller than 800KB."
        );

        editAccountPhotoInput.value = "";

        return;
      }

      const reader = new FileReader();

      reader.onload = (event) => {

        editAccountPhotoData =
          event.target.result;

        editAccountPhoto.src =
          editAccountPhotoData;
      };

      reader.readAsDataURL(file);
    }
  );
}


// Save changes

if (saveAccountChangesBtn) {

  saveAccountChangesBtn.addEventListener(
    "click",
    async () => {

      if (!auth.currentUser) {

        alert("Please log in first.");

        return;
      }

      const name =
        editAccountName.value.trim();

      const username =
        editAccountUsername.value.trim();

      const age =
        editAccountAge.value.trim();

      const countryIso = editAccountNationality.value;


      if (!name) {

        alert("Please enter your name.");

        return;
      }

      if (!username) {

        alert("Please enter your username.");

        return;
      }

      const nameCheck = validateName(name);
      if (!nameCheck.ok) {
        alert(nameCheck.error);
        return;
      }

      const countryObj = countryByIso(countryIso);
      if (!countryObj) {
        alert("Please choose your country.");
        return;
      }


      try {

        saveAccountChangesBtn.disabled = true;

        saveAccountChangesBtn.textContent =
          "Saving...";


        const userRef = doc(
          db,
          "users",
          auth.currentUser.uid
        );


        await updateDoc(userRef, {
          name: nameCheck.value,
          username: username,
          country: countryObj.name,
          countryCode: countryObj.iso,
          nationality: countryObj.name,
          photoURL: editAccountPhotoData
        });


        // Keep the current name updated

        currentUserName = name;


        const usernameElement =
          document.getElementById("username");

        if (usernameElement) {
          usernameElement.textContent =
            name;
        }


        if (typeof loadFriends === "function") {
          await loadFriends();
        }


        if (typeof loadMyProfilePopover === "function") {
          await loadMyProfilePopover();
        }


        if (typeof loadMyProfilePicture === "function") {
          await loadMyProfilePicture();
        }


        alert(
          "Account updated successfully!"
        );

        editAccountModal.classList.remove("show");


      } catch (error) {

        console.error(
          "Save account error:",
          error
        );

        alert(
          "Failed to update account: " +
          error.message
        );

      } finally {

        saveAccountChangesBtn.disabled = false;

        saveAccountChangesBtn.textContent =
          "💾 Save Changes";
      }
    }
  );
}


// Close Edit Account

if (editAccountCloseBtn && editAccountModal) {

  editAccountCloseBtn.addEventListener(
    "click",
    () => {
      editAccountModal.classList.remove("show");
    }
  );
}


// Close by clicking outside

if (editAccountModal) {

  editAccountModal.addEventListener(
    "click",
    (event) => {

      if (event.target === editAccountModal) {
        editAccountModal.classList.remove("show");
      }

    }
  );
}
// ==================================================
// CHANGE PASSWORD
// ==================================================

const changePasswordBtn =
  document.getElementById("changePasswordBtn");

const changePasswordModal =
  document.getElementById("changePasswordModal");

const changePasswordCloseBtn =
  document.getElementById("changePasswordCloseBtn");

const newPasswordInput =
  document.getElementById("newPasswordInput");

const confirmPasswordInput =
  document.getElementById("confirmPasswordInput");

const saveNewPasswordBtn =
  document.getElementById("saveNewPasswordBtn");


// Open Change Password

if (changePasswordBtn && changePasswordModal) {

  changePasswordBtn.addEventListener("click", () => {

    if (!auth.currentUser) {
      alert("Please log in first.");
      return;
    }

    newPasswordInput.value = "";
    confirmPasswordInput.value = "";

    changePasswordModal.classList.add("show");

  });
}


// Save new password

if (saveNewPasswordBtn) {

  saveNewPasswordBtn.addEventListener(
    "click",
    async () => {

      const newPassword =
        newPasswordInput.value;

      const confirmPassword =
        confirmPasswordInput.value;


      if (!newPassword) {
        alert("Please enter a new password.");
        return;
      }

      if (newPassword.length < 6) {
        alert("Password must be at least 6 characters.");
        return;
      }

      if (newPassword !== confirmPassword) {
        alert("The passwords do not match.");
        return;
      }

      if (!auth.currentUser) {
        alert("Please log in again.");
        return;
      }


      try {

        saveNewPasswordBtn.disabled = true;

        saveNewPasswordBtn.textContent =
          "Changing...";


        await updatePassword(
          auth.currentUser,
          newPassword
        );


        alert(
          "Password changed successfully!"
        );


        changePasswordModal.classList.remove("show");


      } catch (error) {

        console.error(
          "Change password error:",
          error
        );


        if (error.code === "auth/requires-recent-login") {

          alert(
            "For security, please log out and log in again before changing your password."
          );

        } else {

          alert(
            "Failed to change password: " +
            error.message
          );

        }

      } finally {

        saveNewPasswordBtn.disabled = false;

        saveNewPasswordBtn.textContent =
          "🔑 Change Password";

      }

    }
  );
}


// Close

if (changePasswordCloseBtn && changePasswordModal) {

  changePasswordCloseBtn.addEventListener(
    "click",
    () => {
      changePasswordModal.classList.remove("show");
    }
  );

}


// Close by clicking outside

if (changePasswordModal) {

  changePasswordModal.addEventListener(
    "click",
    (event) => {

      if (event.target === changePasswordModal) {
        changePasswordModal.classList.remove("show");
      }

    }
  );

}
// ==================================================
// CHANGE EMAIL
// ==================================================

const changeEmailBtn =
  document.getElementById("changeEmailBtn");

const changeEmailModal =
  document.getElementById("changeEmailModal");

const changeEmailCloseBtn =
  document.getElementById("changeEmailCloseBtn");

const newEmailInput =
  document.getElementById("newEmailInput");

const saveNewEmailBtn =
  document.getElementById("saveNewEmailBtn");


// Open Change Email

if (changeEmailBtn && changeEmailModal) {

  changeEmailBtn.addEventListener("click", () => {

    if (!auth.currentUser) {
      alert("Please log in first.");
      return;
    }

    newEmailInput.value =
      auth.currentUser.email || "";

    changeEmailModal.classList.add("show");

  });

}


// Save new email

if (saveNewEmailBtn) {

  saveNewEmailBtn.addEventListener(
    "click",
    async () => {

      if (!auth.currentUser) {
        alert("Please log in first.");
        return;
      }

      const newEmail =
        newEmailInput.value.trim();


      if (!newEmail) {
        alert("Please enter a new email.");
        return;
      }


      if (!newEmail.includes("@")) {
        alert("Please enter a valid email address.");
        return;
      }


      if (
        newEmail.toLowerCase() ===
        auth.currentUser.email?.toLowerCase()
      ) {

        alert(
          "This is already your current email."
        );

        return;
      }


      try {

        saveNewEmailBtn.disabled = true;

        saveNewEmailBtn.textContent =
          "Changing...";


        // Change Firebase Authentication email

        await updateEmail(
          auth.currentUser,
          newEmail
        );


        // Update Firestore profile

        const userRef = doc(
          db,
          "users",
          auth.currentUser.uid
        );

        await updateDoc(userRef, {
          email: newEmail
        });


        alert(
          "Email changed successfully!"
        );


        changeEmailModal.classList.remove("show");


      } catch (error) {

        console.error(
          "Change email error:",
          error
        );


        if (
          error.code ===
          "auth/requires-recent-login"
        ) {

          alert(
            "For security, please log out and log in again, then try changing your email."
          );

        } else if (
          error.code ===
          "auth/email-already-in-use"
        ) {

          alert(
            "That email is already being used by another account."
          );

        } else if (
          error.code ===
          "auth/invalid-email"
        ) {

          alert(
            "Please enter a valid email address."
          );

        } else {

          alert(
            "Failed to change email: " +
            error.message
          );

        }

      } finally {

        saveNewEmailBtn.disabled = false;

        saveNewEmailBtn.textContent =
          "📧 Change Email";

      }

    }
  );

}


// Close button

if (changeEmailCloseBtn && changeEmailModal) {

  changeEmailCloseBtn.addEventListener(
    "click",
    () => {

      changeEmailModal.classList.remove("show");

    }
  );

}


// Close outside

if (changeEmailModal) {

  changeEmailModal.addEventListener(
    "click",
    (event) => {

      if (event.target === changeEmailModal) {

        changeEmailModal.classList.remove("show");

      }

    }
  );

}
// ==================================================
// ACCOUNT — ONLY ONE POPOVER OPEN AT A TIME
// ==================================================

const accountSubPopovers = [
  document.getElementById("accountInfoModal"),
  document.getElementById("editAccountModal"),
  document.getElementById("changePasswordModal"),
  document.getElementById("profileVisibilityPopover"),
  document.getElementById("changeEmailModal")
];

function closeAllAccountSubPopovers(exceptModal = null) {

  accountSubPopovers.forEach((modal) => {

    if (modal && modal !== exceptModal) {
      modal.classList.remove("show");
    }

  });

}

// Wire it up: opening one account sub-popover closes the others
[
  ["accountInfoBtn", "accountInfoModal"],
  ["editAccountBtn", "editAccountModal"],
  ["changePasswordBtn", "changePasswordModal"],
  ["changeEmailBtn", "changeEmailModal"]
].forEach(([buttonId, modalId]) => {

  const button =
    document.getElementById(buttonId);

  const modal =
    document.getElementById(modalId);

  if (button && modal) {

    button.addEventListener(
      "click",
      () => {
        closeAllAccountSubPopovers(modal);
      }
    );

  }

});
// MY FRIENDS BUTTON
const myFriendsBtn = document.getElementById("myFriendsBtn");
const myFriendsModal = document.getElementById("myFriendsModal");
const closeMyFriendsBtn = document.getElementById("closeMyFriendsBtn");
const myFriendsList = document.getElementById("myFriendsList");

myFriendsBtn?.addEventListener("click", async () => {
  myFriendsModal.style.display = "flex";
  myFriendsList.innerHTML = "<p>Loading friends...</p>";

  try {
    const user = auth.currentUser;

    if (!user) {
      myFriendsList.innerHTML = "<p>Please sign in first.</p>";
      return;
    }

    const userRef = doc(db, "users", user.uid);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists()) {
      myFriendsList.innerHTML = "<p>Your profile was not found.</p>";
      return;
    }

    const legacyFriends = Array.isArray(userSnap.data().friends)
      ? userSnap.data().friends
      : [];
    let linkedFriends = [];
    try {
      const linkSnap = await getDocs(
        collection(db, "users", user.uid, "friends")
      );
      linkedFriends = linkSnap.docs.map((d) => d.id);
    } catch (linkError) {
      console.warn("Could not read friends list:", linkError);
    }
    const friends = Array.from(
      new Set([...linkedFriends, ...legacyFriends])
    );

    if (!Array.isArray(friends) || friends.length === 0) {
      myFriendsList.innerHTML = "<p>You have no friends yet.</p>";
      return;
    }

    myFriendsList.innerHTML = "";

    for (const friendUid of friends) {
      const friendSnap = await getDoc(doc(db, "users", friendUid));

      if (!friendSnap.exists()) continue;

      const friend = friendSnap.data();
      const item = document.createElement("div");
      item.className = "my-friend-item";

      const img = document.createElement("img");
      img.src = friend.photoURL || friend.profilePicture || "";
      img.alt = "";
      img.onerror = () => {
        img.onerror = null;
        img.src = "https://placehold.co/100x100?text=User";
      };

      const details = document.createElement("div");
      details.className = "my-friend-details";

      const name = document.createElement("strong");
      name.textContent = friend.name || friend.username || "User";

      const username = document.createElement("small");
      username.textContent = friend.username
        ? "@" + friend.username
        : "";

      details.append(name, username);
      item.append(img, details);
      myFriendsList.appendChild(item);
    }

    if (!myFriendsList.children.length) {
      myFriendsList.innerHTML = "<p>No friends found.</p>";
    }
  } catch (error) {
    console.error("Failed to load friends:", error);
    myFriendsList.innerHTML =
      "<p>Couldn't load friends. Please try again.</p>";
  }
});

closeMyFriendsBtn?.addEventListener("click", () => {
  myFriendsModal.style.display = "none";
});

myFriendsModal?.addEventListener("click", (event) => {
  if (event.target === myFriendsModal) {
    myFriendsModal.style.display = "none";
  }
});

// =====================================================================
// FRIENDSZONE UPGRADES
//   - profile pictures (header, group messages, news, announcements)
//   - activity feed in Settings > Notifications
//   - logout inside Settings > Account
//   - News Room / Announcements load only when opened
// =====================================================================

// ---------- who is this person? (cached, so each profile loads once) ----------
const fzUserMemo = new Map();

function fzGetUser(uid) {
  if (!uid) return Promise.resolve(null);
  if (fzUserMemo.has(uid)) return fzUserMemo.get(uid);
  const hit = usersCache.find((entry) => entry.id === uid);
  const promise = hit
    ? Promise.resolve({ id: uid, data: hit.data })
    : getDoc(doc(db, "users", uid))
        .then((snap) => (snap.exists() ? { id: uid, data: snap.data() } : null))
        .catch(() => {
          fzUserMemo.delete(uid);
          return null;
        });
  fzUserMemo.set(uid, promise);
  return promise;
}

function fzOpenUserById(uid) {
  fzGetUser(uid).then((user) => {
    if (user) openUserProfilePopover(user.id, user.data, null);
  });
}

// fills in real profile pictures for every <img data-fz-uid="...">
function fzHydrateAvatars(root) {
  if (!root) return;
  root.querySelectorAll("img[data-fz-uid]").forEach((img) => {
    const uid = img.dataset.fzUid;
    if (!uid || img.dataset.fzDone) return;
    img.dataset.fzDone = "1";
    fzGetUser(uid).then((user) => {
      const name = user
        ? user.data.name || user.data.username || user.data.email
        : img.dataset.fzName;
      if (user && user.data.photoURL) {
        img.src = user.data.photoURL;
        fzAvatarFallback(img, name);
      }
    });
  });
}

// tap any profile picture: open that person's profile
document.addEventListener(
  "click",
  (event) => {
    const img = event.target.closest && event.target.closest(".fz-av");
    if (!img || !img.dataset.fzUid) return;
    event.stopPropagation();
    event.preventDefault();
    fzOpenUserById(img.dataset.fzUid);
  },
  true
);

// ---------- picture next to the name at the top ----------
const fzGroupMemo = new Map();

function fzUpdateHeaderAvatar() {
  const img = document.getElementById("chatHeaderAvatar");
  const title = document.getElementById("chatHeaderTitle");
  if (!img || !title) return;

  const label = (title.textContent || "").trim();
  if (!label || label === "FRIEND ZONE CHAT") {
    img.style.display = "none";
    img.dataset.kind = "";
    return;
  }

  if (isGroupChat && selectedGroupId) {
    const groupId = selectedGroupId;
    img.dataset.kind = "group";
    img.src = fzLetterAvatar(label);
    img.style.display = "block";
    if (!fzGroupMemo.has(groupId)) {
      fzGroupMemo.set(
        groupId,
        getDoc(doc(db, "groups", groupId))
          .then((snap) => (snap.exists() ? snap.data() : null))
          .catch(() => null)
      );
    }
    fzGroupMemo.get(groupId).then((group) => {
      if (!group || selectedGroupId !== groupId) return;
      const photo = group.photoURL || group.photo;
      if (photo) {
        img.src = photo;
        fzAvatarFallback(img, label);
      }
    });
    return;
  }

  if (selectedFriendId) {
    const uid = selectedFriendId;
    img.dataset.kind = "user";
    img.src = fzLetterAvatar(label);
    img.style.display = "block";
    fzGetUser(uid).then((user) => {
      if (!user || selectedFriendId !== uid || isGroupChat) return;
      if (user.data.photoURL) {
        img.src = user.data.photoURL;
        fzAvatarFallback(img, label);
      }
    });
    return;
  }

  img.style.display = "none";
}

(function fzWireHeader() {
  const title = document.getElementById("chatHeaderTitle");
  const img = document.getElementById("chatHeaderAvatar");
  if (!title || !img) return;
  new MutationObserver(fzUpdateHeaderAvatar).observe(title, {
    childList: true,
    characterData: true,
    subtree: true
  });
  img.addEventListener("click", () => {
    if (img.dataset.kind === "group") {
      const info = document.getElementById("groupInfoAction");
      if (info) info.click();
    } else if (img.dataset.kind === "user" && selectedFriendId) {
      fzOpenUserById(selectedFriendId);
    }
  });
})();

// ---------- News Room / Announcements: load on first open ----------
function fzEnsureNewsRoom() {
  if (!unsubscribeNewsRoom) loadNewsRoom();
}

function fzEnsureAnnouncements() {
  if (!unsubscribeAnnouncements) loadAnnouncements();
}

// ---------- logout lives in Settings > Account ----------
(function fzWireLogout() {
  const accountLogout = document.getElementById("accountLogoutBtn");
  if (!accountLogout) return;
  accountLogout.addEventListener("click", () => {
    const real = document.getElementById("logoutBtn");
    if (real) real.click();
  });
})();

// ---------- activity feed (Settings > Notifications) ----------
let fzActivityUnsub = null;

// writes one line into the OTHER person's activity feed
async function fzLogActivity(targetUid, type, extra) {
  try {
    const me = auth.currentUser;
    if (!me || !targetUid) return;
    if (targetUid === me.uid && type !== "rank") return;
    const info = extra || {};
    let id = type + "_" + me.uid;
    if (type === "group_added") id = "group_" + (info.groupId || "");
    if (type === "rank") id = "rank_" + (info.rankName || "");
    const entry = {
      type: type,
      actorId: me.uid,
      actorName: String(currentUserName || "Someone").slice(0, 60),
      read: false,
      createdAt: serverTimestamp()
    };
    if (info.groupId) entry.groupId = String(info.groupId);
    if (info.groupName) entry.groupName = String(info.groupName).slice(0, 80);
    if (info.rankName) entry.rankName = String(info.rankName).slice(0, 40);
    await setDoc(doc(db, "users", targetUid, "activity", id), entry);
  } catch (error) {
    // already exists / not allowed: nothing to do
  }
}
window.fzLogActivity = fzLogActivity;

function fzSetActivityBadge(count) {
  document.querySelectorAll(".fz-notif-badge").forEach((el) => el.remove());
  if (!count) return;
  ["rightSettingsBtn", "settingsNotificationsBtn"].forEach((id) => {
    const host = document.getElementById(id);
    if (!host) return;
    const badge = document.createElement("span");
    badge.className = "fz-notif-badge";
    badge.textContent = count > 99 ? "99+" : String(count);
    host.appendChild(badge);
  });
}

function fzStartActivity() {
  const me = auth.currentUser;
  if (!me || fzActivityUnsub) return;
  try {
    fzActivityUnsub = onSnapshot(
      query(
        collection(db, "users", me.uid, "activity"),
        where("read", "==", false),
        limit(50)
      ),
      (snap) => fzSetActivityBadge(snap.size),
      () => {}
    );
  } catch (error) {}
}

function fzTimeAgo(ts) {
  const date = ts && ts.toDate ? ts.toDate() : null;
  if (!date) return "just now";
  const sec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (sec < 60) return "just now";
  const min = Math.floor(sec / 60);
  if (min < 60) return min + "m ago";
  const hr = Math.floor(min / 60);
  if (hr < 24) return hr + "h ago";
  const day = Math.floor(hr / 24);
  if (day < 7) return day + "d ago";
  return date.toLocaleDateString([], { day: "numeric", month: "short" });
}

function fzActivityRow(a) {
  const name = escapeHTML(a.actorName || "Someone");
  let icon = "bell";
  let text = escapeHTML(a.text || "New activity");
  if (a.type === "like") {
    icon = "heart";
    text = "<b>" + name + "</b> liked your profile";
  } else if (a.type === "friend_request") {
    icon = "user";
    text = "<b>" + name + "</b> sent you a friend request";
  } else if (a.type === "friend_accepted") {
    icon = "check";
    text = "<b>" + name + "</b> accepted your friend request";
  } else if (a.type === "group_added") {
    icon = "users";
    text =
      "<b>" + name + "</b> added you to <b>" +
      escapeHTML(a.groupName || "a group") + "</b>";
  } else if (a.type === "rank") {
    icon = "crown";
    text = "You reached <b>" + escapeHTML(a.rankName || "a new") + "</b> rank";
  } else if (a.type === "prize") {
    icon = "crown";
    text = "You won the <b>" + escapeHTML(a.text || "monthly") + "</b> rank prize!";
  } else if (a.type === "mention") {
    icon = "message";
    text = "<b>" + name + "</b> mentioned you in the Live Room";
  } else if (a.type === "reply") {
    icon = "message";
    text = "<b>" + name + "</b> replied to your message in the Live Room";
  } else if (a.type === "reaction") {
    icon = "heart";
    text = "<b>" + name + "</b> reacted " + escapeHTML(a.emoji || "") + " to your message in the Live Room";
  }
  if (a.text && ["mention", "reply", "reaction"].includes(a.type)) {
    text += '<div class="fz-act-snip">\u201C' + escapeHTML(a.text) + "\u201D</div>";
  }

  const row = document.createElement("div");
  row.className = "fz-act" + (a.read === false ? " unread" : "");
  const person = a.type !== "rank" && a.type !== "prize" && a.actorId;
  row.innerHTML =
    (person
      ? '<img class="fz-av fz-av-act" data-fz-uid="' + escapeHTML(a.actorId) +
        '" data-fz-name="' + name + '" src="' + fzLetterAvatar(a.actorName) + '" alt="">'
      : '<span class="fz-act-trophy"><svg class="fz-icon" aria-hidden="true"><use href="#icon-crown"></use></svg></span>') +
    '<div class="fz-act-body"><div class="fz-act-text">' + text + "</div><small>" +
    fzTimeAgo(a.createdAt) + "</small></div>" +
    '<span class="fz-act-icon"><svg class="fz-icon" aria-hidden="true"><use href="#icon-' +
    icon + '"></use></svg></span>';
  if (person) {
    row.addEventListener("click", () => fzOpenUserById(a.actorId));
    fzHydrateAvatars(row);
  }
  return row;
}

async function fzOpenActivityFeed() {
  const list = document.getElementById("notificationsList");
  const me = auth.currentUser;
  if (!list || !me) return;

  const note = (text) =>
    '<div class="notification-empty"><svg class="fz-icon" aria-hidden="true"><use href="#icon-bell"></use></svg><span>' +
    text + "</span></div>";

  list.innerHTML = note("Loading...");
  let docs = [];
  try {
    const snap = await getDocs(
      query(
        collection(db, "users", me.uid, "activity"),
        orderBy("createdAt", "desc"),
        limit(50)
      )
    );
    docs = snap.docs;
  } catch (error) {
    console.warn("Activity feed error:", error);
    list.innerHTML = note("Could not load your activity.");
    return;
  }

  if (!docs.length) {
    list.innerHTML = note("Nothing yet. Likes, friend requests and group invites show up here.");
    return;
  }

  list.innerHTML = "";
  docs.forEach((d) => list.appendChild(fzActivityRow(d.data())));

  const unread = docs.filter((d) => d.data().read === false);
  if (unread.length) {
    const batch = writeBatch(db);
    unread.forEach((d) => batch.update(d.ref, { read: true }));
    batch.commit().then(() => fzSetActivityBadge(0)).catch(() => {});
  }
}

(function fzWireActivity() {
  const open = document.getElementById("settingsNotificationsBtn");
  if (open) open.addEventListener("click", fzOpenActivityFeed);

  const clear = document.getElementById("fzActivityClearBtn");
  if (clear) {
    clear.addEventListener("click", async () => {
      const me = auth.currentUser;
      if (!me) return;
      if (!confirm("Clear all your activity?")) return;
      try {
        const snap = await getDocs(
          query(collection(db, "users", me.uid, "activity"), limit(400))
        );
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        fzSetActivityBadge(0);
        fzOpenActivityFeed();
      } catch (error) {
        alert("Could not clear your activity.");
      }
    });
  }
})();
