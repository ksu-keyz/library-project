(function () {
  "use strict";

  const db = window.libraryDb;
  const Auth = window.LibraryAuth;
  const $ = function (id) { return document.getElementById(id); };

  const badge = $("connectionBadge");
  const sessionGuest = $("sessionGuest");
  const sessionUser = $("sessionUser");
  const userEmail = $("userEmail");
  const userRole = $("userRole");
  const adminLink = $("adminLink");
  const signOutButton = $("signOutButton");
  const accessText = $("accessText");
  const profileForm = $("profileForm");
  const profileName = $("profileName");
  const saveProfileButton = $("saveProfileButton");
  const profileStatus = $("profileStatus");
  const adminBookPanel = $("adminBookPanel");

  const form = $("bookForm");
  const idInput = $("bookId");
  const titleInput = $("title");
  const authorInput = $("author");
  const yearInput = $("year");
  const priceInput = $("price");
  const saveButton = $("saveButton");
  const cancelButton = $("cancelButton");
  const formStatus = $("formStatus");
  const searchInput = $("search");
  const listStatus = $("listStatus");
  const rows = $("bookRows");
  const emptyState = $("emptyState");
  const bookCount = $("bookCount");

  let books = [];
  let session = null;
  let profile = null;
  let canEdit = false;

  function setStatus(element, message, isError, isSuccess) {
    element.textContent = message;
    element.classList.toggle("is-error", Boolean(isError));
    element.classList.toggle("is-success", Boolean(isSuccess));
    if (element === badge) {
      element.classList.toggle("is-connected", Boolean(isSuccess));
    }
  }

  function clearForm() {
    form.reset();
    idInput.value = "";
    saveButton.textContent = "Add book";
    cancelButton.hidden = true;
    if (canEdit) titleInput.focus();
  }

  function money(value) {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(value) || 0);
  }

  function cell(text) {
    const td = document.createElement("td");
    td.textContent = text;
    return td;
  }

  function actionButton(label, action, id, isDanger) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "link-button" + (isDanger ? " link-button--danger" : "");
    button.textContent = label;
    button.dataset.action = action;
    button.dataset.id = String(id);
    return button;
  }

  function render() {
    const query = searchInput.value.trim().toLowerCase();
    const visible = books.filter(function (book) {
      return (
        book.name.toLowerCase().includes(query) ||
        (book.author || "").toLowerCase().includes(query)
      );
    });

    rows.replaceChildren();

    visible.forEach(function (book) {
      const tr = document.createElement("tr");
      tr.append(
        cell(book.name),
        cell(book.author || "—"),
        cell(book.year ? String(book.year) : "—"),
        cell(money(book.price))
      );

      const actions = document.createElement("td");
      actions.className = "right";
      if (canEdit) {
        const group = document.createElement("div");
        group.className = "row-actions";
        group.append(
          actionButton("Edit", "edit", book.id, false),
          actionButton("Delete", "delete", book.id, true)
        );
        actions.append(group);
      } else {
        actions.textContent = "—";
      }
      tr.append(actions);
      rows.append(tr);
    });

    bookCount.textContent = String(books.length);
    emptyState.hidden = visible.length > 0;
  }

  async function refreshAuth() {
    session = await Auth.getSession();

    if (!session) {
      profile = null;
      canEdit = false;
      sessionGuest.hidden = false;
      sessionUser.hidden = true;
      adminLink.hidden = true;
      profileForm.hidden = true;
      adminBookPanel.hidden = true;
      accessText.textContent = "You are browsing as a guest. Sign in to see your profile and role-based content.";
      render();
      return;
    }

    const { data, error } = await Auth.getUser();
    if (error || !data.user) {
      setStatus(profileStatus, "Could not read your account: " + (error ? error.message : "unknown error"), true);
      return;
    }

    const result = await Auth.ensureProfile(data.user);
    if (result.error) {
      setStatus(profileStatus, "Profile setup failed: " + result.error.message, true);
      return;
    }

    profile = result.profile;
    canEdit = Boolean(profile && profile.role === "admin");

    sessionGuest.hidden = true;
    sessionUser.hidden = false;
    userEmail.textContent = profile ? profile.email : data.user.email;
    userRole.textContent = profile ? profile.role : "unknown";
    userRole.className = "role-pill role-pill--" + (canEdit ? "admin" : "user");
    adminLink.hidden = !canEdit;
    profileForm.hidden = false;
    profileName.value = profile ? profile.name : "";
    adminBookPanel.hidden = !canEdit;

    accessText.textContent = canEdit
      ? "Administrator: add, edit, and delete books here, and assign roles on the Manage users page."
      : "Regular user: browse the catalog and edit your own display name. Only an administrator can change books.";

    render();
  }

  async function loadBooks() {
    setStatus(listStatus, "Loading books…");
    const { data, error } = await db.from("books").select("*").order("id", { ascending: true });

    if (error) {
      setStatus(listStatus, "Could not load books: " + error.message, true);
      books = [];
      render();
      return;
    }

    books = data || [];
    setStatus(listStatus, "");
    render();
  }

  async function handleProfileSubmit(event) {
    event.preventDefault();
    if (!session || !profile) return;

    setStatus(profileStatus, "Saving profile…");
    const { error } = await db
      .from("profiles")
      .update({ name: profileName.value.trim() })
      .eq("id", session.user.id);

    if (error) {
      setStatus(profileStatus, "Profile update failed: " + error.message, true);
      return;
    }

    setStatus(profileStatus, "Profile saved.", false, true);
    await refreshAuth();
  }

  async function handleSignOut() {
    const { error } = await Auth.signOut();
    if (error) {
      setStatus(profileStatus, "Sign out failed: " + error.message, true);
      return;
    }
    await refreshAuth();
  }

  async function saveBook(event) {
    event.preventDefault();
    if (!canEdit) return;

    const payload = {
      name: titleInput.value.trim(),
      author: authorInput.value.trim(),
      year: Number(yearInput.value),
      price: Number(priceInput.value)
    };

    if (!payload.name || !payload.author || !Number.isFinite(payload.year) || !Number.isFinite(payload.price)) {
      setStatus(formStatus, "Please fill in every field with a valid value.", true);
      return;
    }

    setStatus(formStatus, "Saving…");
    const id = idInput.value;
    const result = id
      ? await db.from("books").update(payload).eq("id", Number(id))
      : await db.from("books").insert(payload);

    if (result.error) {
      setStatus(formStatus, "Save failed: " + result.error.message, true);
      return;
    }

    setStatus(formStatus, id ? "Book updated." : "Book added.", false, true);
    clearForm();
    await loadBooks();
  }

  function editBook(id) {
    if (!canEdit) return;
    const book = books.find(function (item) { return item.id === id; });
    if (!book) return;

    idInput.value = String(book.id);
    titleInput.value = book.name;
    authorInput.value = book.author || "";
    yearInput.value = book.year || "";
    priceInput.value = book.price;
    saveButton.textContent = "Save changes";
    cancelButton.hidden = false;
    setStatus(formStatus, "Editing “" + book.name + "”.");
    form.scrollIntoView({ behavior: "smooth", block: "start" });
    titleInput.focus();
  }

  async function deleteBook(id) {
    if (!canEdit) return;
    const book = books.find(function (item) { return item.id === id; });
    if (!book || !window.confirm("Delete “" + book.name + "”? This cannot be undone.")) return;

    setStatus(listStatus, "Deleting…");
    const { error } = await db.from("books").delete().eq("id", id);
    if (error) {
      setStatus(listStatus, "Delete failed: " + error.message, true);
      return;
    }

    setStatus(listStatus, "Book deleted.", false, true);
    await loadBooks();
  }

  profileForm.addEventListener("submit", handleProfileSubmit);
  signOutButton.addEventListener("click", handleSignOut);
  form.addEventListener("submit", saveBook);
  cancelButton.addEventListener("click", function () {
    clearForm();
    setStatus(formStatus, "");
  });
  searchInput.addEventListener("input", render);
  rows.addEventListener("click", function (event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const id = Number(button.dataset.id);
    if (button.dataset.action === "edit") editBook(id);
    if (button.dataset.action === "delete") deleteBook(id);
  });

  Auth.onChange(function (event) {
    if (event === "SIGNED_IN" || event === "SIGNED_OUT") refreshAuth();
  });

  (async function init() {
    await refreshAuth();
    await loadBooks();
    setStatus(badge, "Connected", false, true);
  })();
})();
