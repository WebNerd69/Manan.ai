# Workflow reading and assumptions

The one-page Figma PDF is the source of truth for the drawn nodes and connections.

## Confirmed from the diagram

- The entry is `listener node` → `classifier`; the classifier fans out by conversation category.
- Classroom has its own `classroom context` retrieval node. Its dashed purple retrieval arrows feed the classroom agent and the branches that need prior learning context. The classroom agent fans out to notes generation, infographic generation, resource gathering, and important-date collection.
- The notes group contains class overview, lecture summary, related formula/derivation, and important concepts. Its outputs join at the classroom manager. The dashed grey `redo work` arrow returns to the notes generator. The manager flows directly to the summary synthesizer.
- The infographic group contains mindmap, flashcard, flowchart, and graph generation and joins the summary synthesizer directly. The resource group contains video and text resource research and joins the summary synthesizer directly. Dates flow through reminder setting and then to the summary synthesizer. The summary synthesizer flows to the classroom md/context output.
- In the original diagram, Work Meeting has a `work meeting context` retrieval node; Brainstorming and Day-to-Day have no retrieval nodes. The original dashed manager redo loops are around their noted summary branches. The authorized Day-to-Day extension below now sends every active subcategory branch through its manager and merger.
- Dashed purple arrows indicate adding/retrieving context; dashed grey arrows indicate redo work.
- The technology table lists Redis Iris Agent Memory, Redis Iris LangCache, MongoDB, Wispr API, Socket.IO, LangChain, LangGraph, Next.js, Clerk, and Google Calendar. The user later selected AssemblyAI for the listener's realtime transcription path; it replaces Wispr for that integration.

## Ambiguous/operational interpretations

- The classroom manager loop visibly covers only the notes branch. The PDF places the summary synthesizer after the manager and the direct infographic, resource, and reminder branches, then places md/context generation after the synthesizer. This differs from the accompanying text's proposed notes-manager → md merger → synthesizer order; implementation follows the PDF.
- The original Day-to-Day subcategory labels and arrows are readable when zoomed: doctor's appointment → summarizer → manager → md/context; medical shop → note taker → medicine research → md/context; economic → list maker → md/context. This differed from the accompanying text's proposed parallel doctor's-appointment branches. Section 9 records the authorized current topology, including required medical research inputs and shared review/merge.
- The work-meeting manager loop encloses only the meeting summarizer. To-do extraction flows through tech research, and deadlines flow through reminder setting; both join the md/context node directly. The brainstorming manager loop encloses only summary generation; technology research and similar-products research → suggestion join md/context directly.
- A Redis Iris LangCache vendor API contract is not specified in the diagram. Keep that adapter isolated behind its setup interface until the cache is provisioned.

## 9. Authorized Day-to-Day extension (47 nodes)

The two authorized additions are `dayToDaySummaryGenAgent` and `thingsToRememberAgent`; all other graph nodes remain registered. The existing `subCategory` from `dayToDayClassifierAgent` selects the active branch starts:

- `doctorsAppointment`: `summarizerAgent` runs alongside `noteTakerAgent → medicineResearchAgent → thingsToRememberAgent` and `dayToDaySummaryGenAgent`.
- `medicalShop`: `noteTakerAgent → medicineResearchAgent → thingsToRememberAgent` runs alongside `dayToDaySummaryGenAgent`.
- `economic`: `listMakerAgent`, general `thingsToRememberAgent`, and `dayToDaySummaryGenAgent` start in parallel.

The branch outputs are reviewed by the existing `dayToDayManagerAgent`, then assembled by `dayToDayMdMergerContextGenAgent` and indexed in App Context. The Day-to-Day manager is a deferred join so it reviews the completed active branches together. A failed review returns to the classifier node, which retains the already selected `subCategory` and re-runs that branch. The original structured `summarizerAgent` remains unchanged; the new day summary is a short narrative for all three subcategories. Medical `thingsToRememberAgent` only uses transcript instructions plus allowlisted Tavily research tied to medicine names extracted by `noteTakerAgent`.

## 10. Brainstorming research hardening (topology unchanged)

Brainstorming remains the original seven-node branch: `brainstormingAgent` fans out to `summaryGenAgent`, `brainstormingTechResearcherAgent`, and `similarProductsResearcherAgent`; the similar-products branch continues to `suggestionAgent`; `summaryGenAgent` feeds the existing manager redo loop, and the manager-approved output, technology researcher, and suggestion join at the existing merger. The manager's redo loop and all Brainstorming node IDs and edges stay as they were. The changes add Tavily research, evidence-bearing output contracts, custom progress events, and stronger manager checks inside the existing nodes only. The Day-to-Day additions documented in §9 do not alter this Brainstorming count or topology.
