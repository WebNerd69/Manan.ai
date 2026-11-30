// @vitest-environment jsdom
import { cleanup, render,screen,waitFor } from "@testing-library/react";
import { afterEach, describe,expect,it } from "vitest";
import { ThingsToRememberRenderer } from "./ThingsToRememberRenderer";

const medical={variant:"medical" as const,highlighted:true,fromConversation:["The pharmacist said to take it after food."],medicines:[{nameAsHeard:"Brand A",resolvedName:"generic A",verified:true,commonSideEffects:["May cause nausea."],seriousSideEffects:["Seek urgent care for trouble breathing."],whatMayHappenAfterUse:["It may cause drowsiness."],precautions:["Avoid alcohol."],whenToContactDoctor:["Call the clinic if symptoms worsen."],sources:[{title:"NHS medicine guide",url:"https://www.nhs.uk/medicines/example"}],flags:[]}],notResearched:[],generalNotes:[],disclaimer:"Confirm with your doctor or pharmacist.",flags:[]};
describe("ThingsToRememberRenderer",()=>{
 afterEach(cleanup);
 it("shows highlighted medical instructions, sourced warnings, flags, and a visible disclaimer",async()=>{
  render(<ThingsToRememberRenderer structured={medical} callout/>);
  expect(screen.getByText("Important")).toBeTruthy();expect(screen.getByText("The pharmacist said to take it after food.")).toBeTruthy();
  await waitFor(()=>expect(screen.getByText("Seek urgent care for trouble breathing.")).toBeTruthy());
  expect(screen.getByText("Confirm with your doctor or pharmacist.")).toBeTruthy();
  expect(screen.getByRole("link",{name:"NHS medicine guide"}).getAttribute("rel")).toBe("noopener noreferrer");
 });
 it("renders the general variant as an unhighlighted list",()=>{
  render(<ThingsToRememberRenderer structured={{...medical,variant:"general",highlighted:false,medicines:[],generalNotes:["Pay the supplier by Friday."],fromConversation:[]}}/>);
  expect(screen.queryByText("Important")).toBeNull();expect(screen.getByText("Pay the supplier by Friday.")).toBeTruthy();expect(screen.getByText("Confirm with your doctor or pharmacist.")).toBeTruthy();
 });
});
