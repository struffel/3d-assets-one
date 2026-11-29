document.body.addEventListener("htmx:responseError", (event) => {
  const form = event.detail.elt.closest("form.editor-row");
  const message = form?.querySelector("[data-update-message]");
  if (message) message.textContent = event.detail.xhr.responseText || "Update failed.";
});

document.body.addEventListener("htmx:load", (event) => {
  const form = event.detail.elt;
  if (!form.matches?.("form.editor-row")) return;
  const message = form.querySelector("[data-update-message]");
  if (message?.textContent === "Updated!") setTimeout(() => { message.textContent = ""; }, 2000);
});