"use client";
import { createContext, useContext, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { ClipboardCheck, X } from "lucide-react";

export const rupiah = (value: string | number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value));
export const percent = (value: number) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(value) + "%";
export function Form({ children, onSubmit, className = "form-stack" }: { children: ReactNode; onSubmit: (data: FormData) => void | Promise<void>; className?: string }) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void onSubmit(new FormData(e.currentTarget));
  }
  return <form className={className} onSubmit={submit}>{children}</form>;
}
export const field = (data: FormData, name: string) => String(data.get(name) ?? "");
export const num = (data: FormData, name: string) => Number(data.get(name));

export const ActionFeedback = createContext("");

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const message = useContext(ActionFeedback);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog aria-labelledby="modal-title" ref={ref} onCancel={e=>{e.preventDefault();close();}} className="modal">
    <header><h2 id="modal-title">{title}</h2><button type="button" aria-label="Tutup" className="icon-btn" onClick={close}><X size={18}/></button></header>
    {message && <p className="error modal-feedback" role="alert">{message}</p>}
    {children}
  </dialog>;
}

export const staffHref = (view: string, id?: string) => "/staff?view=" + view + (id ? "&project=" + encodeURIComponent(id) : "");


export function PageHeading({ eyebrow, title, subtitle, children }: { eyebrow: string; title: string; subtitle: string; children?: ReactNode }) {
  return <div className="page-heading"><div><div className="kicker"><ClipboardCheck size={15}/>{eyebrow}</div><h1>{title}</h1><p>{subtitle}</p></div>{children && <div className="actions">{children}</div>}</div>;
}
