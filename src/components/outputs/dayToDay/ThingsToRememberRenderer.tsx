"use client";
import { useEffect, useState } from "react";
import { AlertTriangle, CircleAlert } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@src/components/ui/accordion";
import { FlagChip } from "./FlagChip";
import { ThingsToRememberSchema, type RememberedMedicine, type ThingsToRemember } from "@src/types/dayToDay";

function SafeSourceLink({ source }: { source: RememberedMedicine["sources"][number] }) {
  let url: URL;
  try { url = new URL(source.url); } catch { return null; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  return <li><a href={url.toString()} target="_blank" rel="noopener noreferrer" className="break-words text-primary underline underline-offset-2">{source.title}</a></li>;
}
function ClaimList({ title, items, serious = false }: { title: string; items: string[]; serious?: boolean }) {
  const Icon = serious ? CircleAlert : undefined;
  return <section className="mt-3"><h4 className={`flex items-center gap-2 text-sm font-semibold ${serious ? "text-destructive" : ""}`}>{Icon && <Icon className="size-4" aria-hidden="true"/>}{title}</h4>{items.length ? <ul className={`mt-1 list-disc space-y-1 pl-5 text-sm leading-6 ${serious ? "text-destructive" : "text-foreground"}`}>{items.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul> : <p className="mt-1 text-sm text-muted-foreground">Not mentioned</p>}</section>;
}
function MedicineDetails({ medicine }: { medicine: RememberedMedicine }) {
  if (!medicine.verified) return <div className="space-y-2 py-2"><p role="note" className="rounded-md border border-amber-700/30 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">{medicine.resolvedName && medicine.flags.some((flag) => flag.type === "research_unavailable") ? `Medicine safety information for ${medicine.resolvedName} couldn't be loaded.` : `Couldn't confirm the medicine name '${medicine.nameAsHeard}'. Please check the label or ask your pharmacist.`}</p>{medicine.flags.map((flag, index) => <FlagChip key={`${flag.type}-${index}`} flag={flag}/>)}</div>;
  return <div className="pb-4">
    {medicine.timingFromConversation && <p className="mt-2 rounded-md bg-muted p-3 text-sm"><strong>Timing from your conversation:</strong> {medicine.timingFromConversation}</p>}
    <ClaimList title="Common side effects" items={medicine.commonSideEffects}/>
    <ClaimList title="Serious side effects and warning signs" items={medicine.seriousSideEffects} serious/>
    <ClaimList title="What may happen after taking it" items={medicine.whatMayHappenAfterUse}/>
    <ClaimList title="Precautions" items={medicine.precautions}/>
    <ClaimList title="When to contact your doctor" items={medicine.whenToContactDoctor}/>
    <section className="mt-3"><h4 className="text-sm font-semibold">Sources</h4>{medicine.sources.length ? <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{medicine.sources.map((source) => <SafeSourceLink key={source.url} source={source}/>)}</ul> : <p className="mt-1 text-sm text-muted-foreground">Not mentioned</p>}</section>
  </div>;
}
function RememberContent({ value }: { value: ThingsToRemember }) {
  const [openMedicine, setOpenMedicine] = useState<string | undefined>();
  useEffect(() => { const mobile = typeof window.matchMedia === "function" && window.matchMedia("(max-width: 639px)").matches; if (!mobile) setOpenMedicine(value.medicines[0]?.nameAsHeard); }, [value.medicines]);
  const common = <section><h3 className="text-sm font-semibold">From your conversation</h3>{value.fromConversation.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">{value.fromConversation.map((line, index) => <li key={`${line}-${index}`}>{line}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">Not mentioned</p>}</section>;
  return <div className="space-y-5">
    {value.variant === "medical" ? <>{common}{value.medicines.length > 0 && <Accordion type="single" collapsible value={openMedicine ?? ""} onValueChange={(nextValue) => setOpenMedicine(nextValue || undefined)} className="rounded-md border px-3">{value.medicines.map((medicine, index) => <AccordionItem key={`${medicine.nameAsHeard}-${index}`} value={medicine.nameAsHeard}><AccordionTrigger>{medicine.nameAsHeard}{medicine.resolvedName && <span className="ml-1 text-muted-foreground">→ {medicine.resolvedName}</span>}</AccordionTrigger><AccordionContent><MedicineDetails medicine={medicine}/></AccordionContent></AccordionItem>)}</Accordion>}{value.notResearched.length > 0 && <section className="rounded-md border border-amber-700/30 bg-amber-50 p-3 text-amber-950 dark:bg-amber-950 dark:text-amber-100"><h3 className="font-semibold">Not researched</h3><ul className="mt-1 list-disc pl-5 text-sm">{value.notResearched.map((name) => <li key={name}>{name}: Not researched. Ask your pharmacist.</li>)}</ul></section>}</> : <section><h3 className="text-sm font-semibold">Amounts, deadlines, commitments, and follow-up</h3>{value.generalNotes.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">{value.generalNotes.map((line, index) => <li key={`${line}-${index}`}>{line}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">Not mentioned</p>}</section>}
    {value.flags.length > 0 && <div className="flex flex-wrap gap-2" aria-label="Things to remember flags">{value.flags.map((flag, index) => <FlagChip key={`${flag.type}-${index}`} flag={flag}/>)}</div>}
    <p className="border-t pt-3 text-sm font-semibold">{value.disclaimer}</p>
  </div>;
}
export function ThingsToRememberRenderer({ structured, callout = false }: { structured: unknown; callout?: boolean }) {
  const parsed = ThingsToRememberSchema.safeParse(structured);
  if (!parsed.success) return <p role="alert" className="text-sm text-muted-foreground">Things to remember could not be displayed.</p>;
  const value = parsed.data;
  return <section aria-label={value.highlighted ? "Important things to remember" : "Things to remember"} className={callout && value.highlighted ? "rounded-xl border-2 border-amber-700/50 bg-amber-50 p-4 text-amber-950 shadow-sm dark:border-amber-300/50 dark:bg-amber-950 dark:text-amber-50 sm:p-5" : "rounded-lg border p-4 sm:p-5"}>
    {callout && value.highlighted && <div className="mb-4 flex items-center gap-2 border-b border-amber-700/25 pb-3 font-semibold dark:border-amber-200/25"><AlertTriangle className="size-5" aria-hidden="true"/><span>Important</span></div>}
    {!callout && <h3 className="mb-4 text-lg font-semibold">Things to remember</h3>}
    <RememberContent value={value}/>
  </section>;
}
