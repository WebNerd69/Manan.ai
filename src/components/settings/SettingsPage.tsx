"use client";
import { useEffect, useState } from "react";
import { UserProfile } from "@clerk/nextjs";
import { PageHeader } from "@src/components/layout/PageHeader";
import { Card, CardContent } from "@src/components/ui/card";
import { Button } from "@src/components/ui/button";
export function SettingsPage() {
  const [language, setLanguage] = useState("English");
  const [timezone, setTimezone] = useState("UTC");
  useEffect(() => { setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone); setLanguage(localStorage.getItem("manan-output-language") ?? "English"); }, []);
  return <div className="mx-auto max-w-3xl p-5 py-8 sm:p-8"><PageHeader title="Settings" description="Personalize how Manan organizes and displays your notes."/>
    <Card><CardContent className="space-y-5 p-5"><label className="block text-sm font-medium">Output language<select className="mt-2 block h-11 w-full rounded-lg border bg-background px-3" value={language} onChange={(event) => { setLanguage(event.target.value); localStorage.setItem("manan-output-language", event.target.value); }}><option>English</option><option>हिन्दी</option><option>বাংলা</option></select></label><label className="block text-sm font-medium">Timezone<input className="mt-2 block h-11 w-full rounded-lg border bg-background px-3" value={timezone} onChange={(event) => setTimezone(event.target.value)}/></label><Button variant="outline" onClick={() => { localStorage.setItem("manan-timezone", timezone); }}>Save preferences</Button></CardContent></Card>
    <div className="mt-8"><h2 className="mb-3 text-lg font-semibold">Account</h2><UserProfile/></div>
  </div>;
}
