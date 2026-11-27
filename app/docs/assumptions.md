# Workflow reading and assumptions

The one-page Figma PDF is the source of truth for the drawn nodes and connections.

## Confirmed from the diagram

- The entry is `listener node` → `classifier`; the classifier fans out by conversation category.
- Classroom has its own `classroom context` retrieval node. Its dashed purple retrieval arrows feed the classroom agent and the branches that need prior learning context. The classroom agent fans out to notes generation, infographic generation, resource gathering, and important-date collection.
- The notes group contains class overview, lecture summary, related formula/derivation, and important concepts. Its outputs join at the classroom manager. The dashed grey `redo work` arrow returns to the notes generator. The manager flows directly to the summary synthesizer.
- The infographic group contains mindmap, flashcard, flowchart, and graph generation and joins the summary synthesizer directly. The resource group contains video and text resource research and joins the summary synthesizer directly. Dates flow through reminder setting and then to the summary synthesizer. The summary synthesizer flows to the classroom md/context output.
- Work Meeting has a `work meeting context` retrieval node; Brainstorming and Day-to-Day have no retrieval nodes. Each diagram shows its dashed manager redo loop only around the summary agent. The other category branches flow directly to the category md/context output.
- Dashed purple arrows indicate adding/retrieving context; dashed grey arrows indicate redo work.
- The technology table lists Redis Iris Agent Memory, Redis Iris LangCache, MongoDB, Wispr API, Socket.IO, LangChain, LangGraph, Next.js, Clerk, and Google Calendar. The user later selected AssemblyAI for the listener's realtime transcription path; it replaces Wispr for that integration.

## Ambiguous/operational interpretations

- The classroom manager loop visibly covers only the notes branch. The PDF places the summary synthesizer after the manager and the direct infographic, resource, and reminder branches, then places md/context generation after the synthesizer. This differs from the accompanying text's proposed notes-manager → md merger → synthesizer order; implementation follows the PDF.
- The Day-to-Day subcategory labels and arrows are readable when zoomed: doctor's appointment → summarizer → manager → md/context; medical shop → note taker → medicine research → md/context; economic → list maker → md/context. This differs from the accompanying text's proposed parallel doctor's-appointment branches; implementation follows the PDF. Keep `subCategory` in graph state and use conditional routing.
- The work-meeting manager loop encloses only the meeting summarizer. To-do extraction flows through tech research, and deadlines flow through reminder setting; both join the md/context node directly. The brainstorming manager loop encloses only summary generation; technology research and similar-products research → suggestion join md/context directly.
- A Redis Iris LangCache vendor API contract is not specified in the diagram. Keep that adapter isolated behind its setup interface until the cache is provisioned.
