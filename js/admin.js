(function () {
  "use strict";

  const db = window.libraryDb;
  const Auth = window.LibraryAuth;
  const $ = function (id) { return document.getElementById(id); };

  const deniedPanel = $("deniedPanel");
  const deniedMessage = $("deniedMessage");
  const adminAuthForm = $("adminAuthForm");
  const adminAuthEmail = $("adminAuthEmail");
  const adminAuthPassword = $("adminAuthPassword");
  const adminAuthSubmit = $("adminAuthSubmit");
  const adminAuthStatus = $("adminAuthStatus");
  const adminPanel = $("adminPanel");
  const adminEmail = $("adminEmail");
  const adminStatus = $("adminStatus");
  const userRows = $("userRows");
  const userCount = $("userCount");
  const adminSignOut = $("adminSignOut");

  function setStatus(message, isError, isSuccess) {
    adminStatus.textContent = message;
    adminStatus.classList.toggle("is-error", Boolean(isError));
    adminStatus.classList.toggle("is-success", Boolean(isSuccess));
  }

  function deny(message, showSignIn) {
    deniedPanel.hidden = false;
    adminPanel.hidden = true;
    deniedMessage.textContent = message;
    adminAuthForm.hidden = !showSignIn;
    if (!showSignIn) adminAuthStatus.textContent = "";
  }

  function cell(text) {
    const td = document.createElement("td");
    td.textContent = text;
    return td;
  }

  function render(profiles) {
    userRows.replaceChildren();

    profiles.forEach(function (person) {
      const tr = document.createElement("tr");

      const roleCell = document.createElement("td");
      const select = document.createElement("select");
      select.dataset.userId = person.id;
      select.dataset.originalRole = person.role;
      select.setAttribute("aria-label", "Role for " + person.email);
      ["user", "admin"].forEach(function (role) {
        const option = document.createElement("option");
        option.value = role;
        option.textContent = role;
        option.selected = person.role === role;
        select.append(option);
      });
      roleCell.append(select);

      const actionCell = document.createElement("td");
      actionCell.className = "right";
      const save = document.createElement("button");
      save.type = "button";
      save.className = "button button--primary button--small";
      save.textContent = "Save";
      save.dataset.saveFor = person.id;
      actionCell.append(save);

      tr.append(
        cell(person.email),
        cell(person.name || "—"),
        roleCell,
        cell(person.create_date || "—"),
        actionCell
      );
      userRows.append(tr);
    });

    userCount.textContent = String(profiles.length);
  }

  async function loadUsers() {
    setStatus("Loading users…");
    const { data, error } = await db
      .from("profiles")
      .select("id,email,name,role,create_date")
      .order("email", { ascending: true });

    if (error) {
      setStatus("Could not load users: " + error.message, true);
      return;
    }

    render(data || []);
    setStatus("");
  }

  async function saveRole(userId, select) {
    setStatus("Saving role…");
    const { error } = await db
      .from("profiles")
      .update({ role: select.value })
      .eq("id", userId);

    if (error) {
      setStatus("Role change failed: " + error.message, true);
      select.value = select.dataset.originalRole || "user";
      return;
    }

    setStatus("Role updated.", false, true);
    await loadUsers();
  }

  userRows.addEventListener("click", function (event) {
    const button = event.target.closest("button[data-save-for]");
    if (!button) return;
    const id = button.dataset.saveFor;
    const select = userRows.querySelector('select[data-user-id="' + id + '"]');
    if (select) saveRole(id, select);
  });

  adminAuthForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    const email = adminAuthEmail.value.trim();
    const password = adminAuthPassword.value;
    if (!email || !password) {
      adminAuthStatus.textContent = "Enter both email and password.";
      adminAuthStatus.classList.add("is-error");
      return;
    }

    adminAuthStatus.textContent = "Signing in…";
    adminAuthStatus.classList.remove("is-error");
    const { error } = await Auth.signIn(email, password);
    if (error) {
      adminAuthStatus.textContent = error.message;
      adminAuthStatus.classList.add("is-error");
      return;
    }

    adminAuthPassword.value = "";
    adminAuthStatus.textContent = "";
    await init();
  });

  adminSignOut.addEventListener("click", async function () {
    const { error } = await Auth.signOut();
    if (error) {
      setStatus("Sign out failed: " + error.message, true);
      return;
    }
    deny("You have signed out. Sign in again on the sign-in page to manage users.", true);
  });

  async function init() {
    const session = await Auth.getSession();
    if (!session) {
      deny("Sign in with an administrator account to manage users.", true);
      return;
    }

    const { data, error } = await db.auth.getUser();
    if (error || !data.user) {
      deny("Could not read the signed-in user.", true);
      return;
    }

    const result = await Auth.getProfile(data.user.id);
    if (result.error || !result.profile || result.profile.role !== "admin") {
      deny("Access denied. Your role is '" + (result.profile ? result.profile.role : "unknown") + "'. Only administrators can manage users.", false);
      return;
    }

    adminEmail.textContent = result.profile.email;
    deniedPanel.hidden = true;
    adminPanel.hidden = false;
    adminAuthForm.hidden = true;
    await loadUsers();
  }

  init();
})();
