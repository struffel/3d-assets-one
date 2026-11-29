// Delegate so the behavior survives HTMX replacing the creator select.
document.addEventListener("mousedown", (event) => {
  const option = event.target instanceof Element ? event.target.closest("#asset-filters-form select[multiple] option") : null;
  if (!option) return;
  event.preventDefault();
  option.parentElement.focus();
  option.selected = !option.selected;
  document.getElementById("asset-filters-form").dispatchEvent(new Event("change", { bubbles: true }));
});

document.getElementById("asset-filters-form")?.addEventListener("change", () => window.scrollTo(0, 0));