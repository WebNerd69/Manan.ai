import { describe, expect, it } from "vitest";
import { buildTodaySlides } from "./digest";
import type { ClientDigest } from "@src/types/digest";

const data: ClientDigest = { range:"today",timezone:"UTC",generatedAt:"2026-11-29T10:00:00.000Z",decks:[{conversationId:"c1",title:"Class",category:"classroom",createdAt:"2026-11-29T09:00:00.000Z",cards:[{id:"o:0",topic:"Algebra",question:"Q",answer:"A"},{id:"o:1",topic:"Geometry",question:"Q2",answer:"A2"}]}],todoLists:[{conversationId:"c2",title:"Meeting",category:"workMeeting",createdAt:"2026-11-29T08:00:00.000Z",tasks:[{id:"t1",text:"Call",done:false,overdue:false}]}],lists:[{conversationId:"c3",outputId:"o3",title:"Errands",createdAt:"2026-11-29T07:00:00.000Z",items:[{id:"o3:0",text:"Milk",type:"buy",checked:false,version:0}]}],counts:{cards:2,todoLists:1,lists:1,openTasks:1,openListItems:1,total:4}};
describe("buildTodaySlides", () => {
  it("flattens in actionable, list, then per-card order with stable IDs", () => { const slides=buildTodaySlides(data); expect(slides.map((slide)=>slide.kind)).toEqual(["todo","list","flashcard","flashcard"]); expect(slides.map((slide)=>slide.id)).toEqual(["todo:c2","list:o3","card:o:0","card:o:1"]); });
  it("applies each filter without changing item IDs", () => { expect(buildTodaySlides(data,"todos").map((slide)=>slide.id)).toEqual(["todo:c2"]); expect(buildTodaySlides(data,"lists").map((slide)=>slide.id)).toEqual(["list:o3"]); expect(buildTodaySlides(data,"flashcards").map((slide)=>slide.id)).toEqual(["card:o:0","card:o:1"]); });
});
