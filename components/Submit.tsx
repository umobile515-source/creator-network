"use client";
import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

/** Submit button that disables itself while the form is sending, so nothing is saved twice. */
export default function Submit({ children, className, confirm, name, value }: { children: ReactNode; className?: string; confirm?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      name={name}
      value={value}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) return e.preventDefault();
        // Copy the button's name/value into a hidden field, so forms with several buttons always send which one was pressed.
        const form = e.currentTarget.form;
        if (form && name) {
          let h = form.querySelector<HTMLInputElement>(`input[type=hidden][data-submitter="${name}"]`);
          if (!h) {
            h = document.createElement("input");
            h.type = "hidden";
            h.name = name;
            h.dataset.submitter = name;
            form.prepend(h);
          }
          h.value = value ?? "";
        }
      }}
    >
      {pending ? "Working…" : children}
    </button>
  );
}
