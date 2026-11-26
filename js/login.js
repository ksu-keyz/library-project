(function () {
  "use strict";

  const Auth = window.LibraryAuth;
  const $ = function (id) { return document.getElementById(id); };

  const form = $("loginForm");
  const emailInput = $("loginEmail");
  const passwordInput = $("loginPassword");
  const submitButton = $("loginSubmit");
  const modeButton = $("loginModeButton");
  const hint = $("loginHint");
  const status = $("loginStatus");
  const pageTitle = $("pageTitle");

  let mode = "signin";

  function setStatus(message, isError, isSuccess) {
    status.textContent = message;
    status.classList.toggle("is-error", Boolean(isError));
    status.classList.toggle("is-success", Boolean(isSuccess));
  }

  function friendlyError(error) {
    const code = (error && error.code) || "";
    const message = (error && error.message) || "Something went wrong.";

    if (code === "over_email_send_rate_limit" || /rate limit/i.test(message)) {
      return "Supabase's built-in email service is rate-limited. Turn off 'Confirm email' in Dashboard → Authentication → Providers → Email, or wait about an hour and try again.";
    }
    if (code === "email_address_not_authorized" || /not authorized/i.test(message)) {
      return "The built-in email service only sends to team-member addresses. Turn off 'Confirm email' in the Dashboard, or use a team email.";
    }
    return message;
  }

  async function finishSignIn() {
    setStatus("Loading your profile…");
    const { data, error } = await Auth.getUser();
    if (error || !data.user) {
      setStatus("Could not read your account: " + (error ? error.message : "unknown error"), true);
      return;
    }

    // Checks profiles, and inserts the user with role 'user' if the row is missing.
    const result = await Auth.ensureProfile(data.user);
    if (result.error) {
      setStatus("Profile setup failed: " + result.error.message, true);
      return;
    }

    window.location.href = "index.html";
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    if (!email || !password) {
      setStatus("Enter both email and password.", true);
      return;
    }

    setStatus(mode === "signin" ? "Signing in…" : "Creating account…");
    const result = mode === "signin"
      ? await Auth.signIn(email, password)
      : await Auth.signUp(email, password);

    if (result.error) {
      setStatus(friendlyError(result.error), true);
      return;
    }

    if (mode === "signup") {
      if (result.data && result.data.session) {
        await finishSignIn();
        return;
      }
      passwordInput.value = "";
      setStatus("Account created. Check your email to confirm it, then sign in.", false, true);
      mode = "signin";
      submitButton.textContent = "Sign in";
      modeButton.textContent = "Create account";
      pageTitle.textContent = "Sign in";
      hint.hidden = false;
      return;
    }

    passwordInput.value = "";
    await finishSignIn();
  });

  modeButton.addEventListener("click", function () {
    mode = mode === "signin" ? "signup" : "signin";
    submitButton.textContent = mode === "signin" ? "Sign in" : "Create account";
    modeButton.textContent = mode === "signin" ? "Create account" : "Back to sign in";
    pageTitle.textContent = mode === "signin" ? "Sign in" : "Create account";
    hint.hidden = mode !== "signin";
    setStatus("");
  });

  document.querySelectorAll("[data-fill]").forEach(function (button) {
    button.addEventListener("click", function () {
      const isAdmin = button.dataset.fill === "admin";
      emailInput.value = isAdmin ? "admin@library.test" : "user@library.test";
      passwordInput.value = isAdmin ? "Admin123!" : "User123!";
      setStatus("");
    });
  });

  (async function init() {
    if (await Auth.getSession()) {
      window.location.href = "index.html";
    }
  })();
})();
