// ==========================================================
// FORGOT PASSWORD  (sends a reset link to the person's email)
// ==========================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import {
  getAuth,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

import { validateEmail } from "./fz-validate.js";

const firebaseConfig = {
  apiKey: "AIzaSyAxVyuHiNb-NEeXLfMfaq0RS9ERfahORt4",
  authDomain: "friend-zone-chat-city.firebaseapp.com",
  projectId: "friend-zone-chat-city",
  storageBucket: "friend-zone-chat-city.firebasestorage.app",
  messagingSenderId: "1077723243409",
  appId: "1:1077723243409:web:f030fdcd210f0326d93030",
  measurementId: "G-3RD3QLSF3F"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const $ = (id) => document.getElementById(id);
const emailEl = $("email");
const resetBtn = $("resetBtn");
const messageEl = $("message");

function say(text, kind) {
  messageEl.textContent = text;
  messageEl.className = kind || "";
}

function friendlyError(error) {
  switch (error && error.code) {
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/network-request-failed":
      return "No internet connection. Please check your network and try again.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a few minutes and try again.";
    default:
      return "Could not send the reset link. Please try again.";
  }
}

// cooldown so the button can't be spammed
function startCooldown(seconds) {
  let left = seconds;
  resetBtn.disabled = true;
  const timer = setInterval(() => {
    left -= 1;
    if (left <= 0) {
      clearInterval(timer);
      resetBtn.disabled = false;
      resetBtn.textContent = "Send Reset Link";
    } else {
      resetBtn.textContent = "Send again in " + left + "s";
    }
  }, 1000);
  resetBtn.textContent = "Send again in " + left + "s";
}

resetBtn.addEventListener("click", async () => {
  say("", "");

  const check = validateEmail(emailEl.value);
  if (!check.ok) {
    say(check.error, "bad");
    emailEl.focus();
    return;
  }
  const email = check.value;

  resetBtn.disabled = true;
  resetBtn.textContent = "Sending...";

  try {
    await sendPasswordResetEmail(auth, email);
  } catch (error) {
    // "user not found" gets the same message as success, so nobody
    // can use this page to find out which emails have accounts
    if (!(error && error.code === "auth/user-not-found")) {
      console.error("Reset error:", error);
      say(friendlyError(error), "bad");
      resetBtn.disabled = false;
      resetBtn.textContent = "Send Reset Link";
      return;
    }
  }

  say(
    "✅ If an account exists for " + email +
    ", a reset link is on its way. Check your inbox and spam folder.",
    "good"
  );
  startCooldown(60);
});

// pressing Enter in the email box also sends
emailEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !resetBtn.disabled) resetBtn.click();
});
