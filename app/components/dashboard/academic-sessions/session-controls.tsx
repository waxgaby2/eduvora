"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Check, Pencil, Play, Plus, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, inputClass } from "@/app/components/dashboard/field";
import {
  addAcademicTerm,
  completeAcademicSession,
  createAcademicSession,
  deletePlannedAcademicTerm,
  endAcademicTerm,
  startAcademicSession,
  startAcademicTerm,
  updateAcademicSession,
  updateAcademicTerm,
} from "@/app/actions/academic-sessions/manage-sessions";

type Session = {
  id: string; name: string; status: "planned" | "active" | "completed";
  planned_start_date: string | null; planned_end_date: string | null;
};
type Term = {
  id: string; session_id: string; name: string; term_number: number;
  status: "planned" | "active" | "completed";
  planned_start_date: string | null; planned_end_date: string | null;
};

const button = "inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
const primary = button + " bg-[var(--brand)] text-white hover:opacity-90";
const secondary = button + " border border-slate-200 bg-white text-slate-700 hover:bg-slate-50";
const danger = button + " border border-red-200 bg-white text-red-600 hover:bg-red-50";
const dateText = (value: string | null) => value ? new Date(value + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Not set";
const dateRange = (start: string | null, end: string | null) => start || end ? `${dateText(start)} – ${dateText(end)}` : "Dates not set";
const statusStyle = {
  planned: "bg-slate-100 text-slate-600",
  active: "bg-emerald-50 text-emerald-700",
  completed: "bg-blue-50 text-blue-700",
};

function Status({ value }: { value: Session["status"] }) {
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusStyle[value]}`}>{value}</span>;
}

function ModalForm({ title, description, open, onOpenChange, children }: {
  title: string; description: string; open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode;
}) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[460px]">
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      {children}
    </DialogContent>
  </Dialog>;
}

export function CreateSessionButton() {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [name, setName] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const router = useRouter();

  async function submit(e: FormEvent) {
    e.preventDefault(); if (pending) return;
    setPending(true);
    try {
      const result = await createAcademicSession({ name, plannedStartDate: start || null, plannedEndDate: end || null });
      if (!result.success) return void toast.error(result.error);
      toast.success("Academic session created with three default terms.");
      setOpen(false); setName(""); setStart(""); setEnd(""); router.refresh();
    } catch { toast.error("Could not reach the server. Please try again."); }
    finally { setPending(false); }
  }

  return <>
    <button type="button" onClick={() => setOpen(true)} className={primary}><Plus size={17}/> New session</button>
    <ModalForm title="Create academic session" description="A new session starts with three planned terms. You can rename, add or remove planned terms before starting it." open={open} onOpenChange={(v) => !pending && setOpen(v)}>
      <form onSubmit={submit} className="space-y-4">
        <fieldset disabled={pending} className="space-y-4">
          <Field label="Session name" required><input required minLength={4} maxLength={30} value={name} onChange={e=>setName(e.target.value)} className={inputClass} placeholder="e.g. 2026/2027"/></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Planned start"><input type="date" value={start} onChange={e=>setStart(e.target.value)} className={inputClass}/></Field>
            <Field label="Planned end"><input type="date" min={start || undefined} value={end} onChange={e=>setEnd(e.target.value)} className={inputClass}/></Field>
          </div>
          <button className={primary + " w-full"} type="submit">{pending ? "Creating..." : "Create session"}</button>
        </fieldset>
      </form>
    </ModalForm>
  </>;
}

export function SessionDetailsActions({ session, hasActiveTerm }: { session: Session; hasActiveTerm: boolean }) {
  const [editOpen, setEditOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [name, setName] = useState(session.name);
  const [start, setStart] = useState(session.planned_start_date ?? "");
  const [end, setEnd] = useState(session.planned_end_date ?? "");
  const router = useRouter();

  async function run(action: () => Promise<{success: boolean; error?: string}>, success: string, confirmText: string) {
    if (pending || !window.confirm(confirmText)) return;
    setPending(true);
    try { const result = await action(); if (!result.success) return void toast.error(result.error); toast.success(success); router.refresh(); }
    catch { toast.error("Could not reach the server. Please try again."); }
    finally { setPending(false); }
  }
  async function save(e: FormEvent) {
    e.preventDefault(); if (pending) return;
    setPending(true);
    try {
      const result = await updateAcademicSession({sessionId:session.id,name,plannedStartDate:start||null,plannedEndDate:end||null});
      if (!result.success) return void toast.error(result.error);
      toast.success("Session details updated"); setEditOpen(false); router.refresh();
    } catch { toast.error("Could not update the session."); } finally { setPending(false); }
  }

  return <div className="flex flex-wrap gap-2">
    {session.status !== "completed" && <button className={secondary} disabled={pending} onClick={()=>{setName(session.name);setStart(session.planned_start_date??"");setEnd(session.planned_end_date??"");setEditOpen(true)}}><Pencil size={14}/> Edit</button>}
    {session.status === "planned" && <button className={primary} disabled={pending} onClick={()=>run(()=>startAcademicSession(session.id),"Session started","Start this academic session? You can then start one of its terms.")}><Play size={14}/> Start session</button>}
    {session.status === "active" && <button className={secondary} disabled={pending || hasActiveTerm} title={hasActiveTerm ? "End the active term before completing this session." : undefined} onClick={()=>run(()=>completeAcademicSession(session.id),"Session completed","Complete this session? It cannot be reopened.")}><Check size={14}/> Complete session</button>}
    <ModalForm title="Edit academic session" description="Update the session name and planned date range." open={editOpen} onOpenChange={v=>!pending&&setEditOpen(v)}>
      <form onSubmit={save} className="space-y-4"><fieldset disabled={pending} className="space-y-4">
        <Field label="Session name" required><input required minLength={4} maxLength={30} value={name} onChange={e=>setName(e.target.value)} className={inputClass}/></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Planned start"><input type="date" value={start} onChange={e=>setStart(e.target.value)} className={inputClass}/></Field>
          <Field label="Planned end"><input type="date" min={start||undefined} value={end} onChange={e=>setEnd(e.target.value)} className={inputClass}/></Field>
        </div>
        <button type="submit" className={primary+" w-full"}>{pending?"Saving...":"Save changes"}</button>
      </fieldset></form>
    </ModalForm>
  </div>;
}

export function TermActions({ session, term }: { session: Session; term: Term }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [name, setName] = useState(term.name);
  const [number, setNumber] = useState(String(term.term_number));
  const [start, setStart] = useState(term.planned_start_date ?? "");
  const [end, setEnd] = useState(term.planned_end_date ?? "");
  const router = useRouter();
  const canEdit = session.status !== "completed" && term.status === "planned";

  async function run(action: () => Promise<{success:boolean;error?:string}>, message: string, confirmation: string) {
    if (pending || !window.confirm(confirmation)) return;
    setPending(true);
    try { const result=await action(); if(!result.success)return void toast.error(result.error); toast.success(message); router.refresh(); }
    catch { toast.error("Could not reach the server. Please try again."); }
    finally { setPending(false); }
  }
  async function save(e: FormEvent) {
    e.preventDefault(); if(pending)return;
    setPending(true);
    try {
      const result=await updateAcademicTerm({termId:term.id,name,termNumber:Number(number),plannedStartDate:start||null,plannedEndDate:end||null});
      if(!result.success)return void toast.error(result.error);
      toast.success("Term updated");setOpen(false);router.refresh();
    } catch { toast.error("Could not update the term."); } finally { setPending(false); }
  }

  return <div className="flex flex-wrap items-center gap-2">
    {canEdit && <button type="button" className={secondary+" !px-2.5"} disabled={pending} onClick={()=>{setName(term.name);setNumber(String(term.term_number));setStart(term.planned_start_date??"");setEnd(term.planned_end_date??"");setOpen(true)}} aria-label={`Edit ${term.name}`}><Pencil size={14}/></button>}
    {term.status === "planned" && session.status === "active" && <button type="button" className={primary} disabled={pending} onClick={()=>run(()=>startAcademicTerm(term.id),"Term started",`Start ${term.name}?`)}><Play size={14}/> Start term</button>}
    {term.status === "active" && <button type="button" className={secondary} disabled={pending} onClick={()=>run(()=>endAcademicTerm(term.id),"Term ended",`End ${term.name}? This will mark it completed.`)}><Square size={14}/> End term</button>}
    {canEdit && <button type="button" className={danger+" !px-2.5"} disabled={pending} onClick={()=>run(()=>deletePlannedAcademicTerm(term.id),"Planned term removed",`Remove ${term.name}? This cannot be undone.`)} aria-label={`Remove ${term.name}`}><Trash2 size={14}/></button>}
    <ModalForm title="Edit academic term" description="Change the term name, order and planned dates. Only planned terms can be edited." open={open} onOpenChange={v=>!pending&&setOpen(v)}>
      <form onSubmit={save} className="space-y-4"><fieldset disabled={pending} className="space-y-4">
        <Field label="Term name" required><input required maxLength={40} value={name} onChange={e=>setName(e.target.value)} className={inputClass}/></Field>
        <Field label="Term number" required><input type="number" min="1" max="99" required value={number} onChange={e=>setNumber(e.target.value)} className={inputClass}/></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Planned start"><input type="date" value={start} onChange={e=>setStart(e.target.value)} className={inputClass}/></Field>
          <Field label="Planned end"><input type="date" min={start||undefined} value={end} onChange={e=>setEnd(e.target.value)} className={inputClass}/></Field>
        </div>
        <button type="submit" className={primary+" w-full"}>{pending?"Saving...":"Save term"}</button>
      </fieldset></form>
    </ModalForm>
  </div>;
}

export function AddTermButton({ session }: { session: Session }) {
  const [open,setOpen]=useState(false); const [pending,setPending]=useState(false);
  const [name,setName]=useState(""); const [number,setNumber]=useState("4"); const [start,setStart]=useState(""); const [end,setEnd]=useState("");
  const router=useRouter();
  async function submit(e:FormEvent) {
    e.preventDefault();if(pending)return;setPending(true);
    try {
      const result=await addAcademicTerm({sessionId:session.id,name,termNumber:Number(number),plannedStartDate:start||null,plannedEndDate:end||null});
      if(!result.success)return void toast.error(result.error);
      toast.success("Term added");setOpen(false);setName("");setNumber("4");setStart("");setEnd("");router.refresh();
    } catch {toast.error("Could not add the term.");} finally {setPending(false);}
  }
  return <>
    <button type="button" className={secondary} onClick={()=>setOpen(true)}><Plus size={14}/> Add term</button>
    <ModalForm title="Add a term" description="Add another planned term to this session." open={open} onOpenChange={v=>!pending&&setOpen(v)}>
      <form onSubmit={submit} className="space-y-4"><fieldset disabled={pending} className="space-y-4">
        <Field label="Term name" required><input required maxLength={40} value={name} onChange={e=>setName(e.target.value)} className={inputClass} placeholder="e.g. Fourth Term"/></Field>
        <Field label="Term number" required><input type="number" min="1" max="99" required value={number} onChange={e=>setNumber(e.target.value)} className={inputClass}/></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Planned start"><input type="date" value={start} onChange={e=>setStart(e.target.value)} className={inputClass}/></Field>
          <Field label="Planned end"><input type="date" min={start||undefined} value={end} onChange={e=>setEnd(e.target.value)} className={inputClass}/></Field>
        </div>
        <button type="submit" className={primary+" w-full"}>{pending?"Adding...":"Add term"}</button>
      </fieldset></form>
    </ModalForm>
  </>;
}
