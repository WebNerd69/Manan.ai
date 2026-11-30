import { runListener } from "../agents/listener/listener/listener.agent";
import { runClassifier } from "../agents/classifier/classifier/classifier.agent";
import { runClassroomContext } from "../agents/contextRetrieval/classroomContext/classroomContext.agent";
import { runWorkMeetingContext } from "../agents/contextRetrieval/workMeetingContext/workMeetingContext.agent";
import { runClassroom } from "../agents/classroom/classroom/classroom.agent";
import { runNotesGen } from "../agents/classroom/notesGen/notesGen.agent";
import { runClassOverviewGen } from "../agents/classroom/classOverviewGen/classOverviewGen.agent";
import { runLectureSummaryGen } from "../agents/classroom/lectureSummaryGen/lectureSummaryGen.agent";
import { runRelatedFormulaDerivationProvider } from "../agents/classroom/relatedFormulaDerivationProvider/relatedFormulaDerivationProvider.agent";
import { runImportantConceptsExplainer } from "../agents/classroom/importantConceptsExplainer/importantConceptsExplainer.agent";
import { runInfographicGenerator } from "../agents/classroom/infographicGenerator/infographicGenerator.agent";
import { runMindmapGen } from "../agents/classroom/mindmapGen/mindmapGen.agent";
import { runFlashcardGen } from "../agents/classroom/flashcardGen/flashcardGen.agent";
import { runFlowchartGen } from "../agents/classroom/flowchartGen/flowchartGen.agent";
import { runGraphGen } from "../agents/classroom/graphGen/graphGen.agent";
import { runResourceGatherer } from "../agents/classroom/resourceGatherer/resourceGatherer.agent";
import { runVideoResourceResearch } from "../agents/classroom/videoResourceResearch/videoResourceResearch.agent";
import { runTextResourceResearch } from "../agents/classroom/textResourceResearch/textResourceResearch.agent";
import { runClassroomImportantDatesCollector } from "../agents/classroom/classroomImportantDatesCollector/classroomImportantDatesCollector.agent";
import { runClassroomReminderSetter } from "../agents/classroom/classroomReminderSetter/classroomReminderSetter.agent";
import { runClassroomManager } from "../agents/classroom/classroomManager/classroomManager.agent";
import { runClassroomMdMergerContextGen } from "../agents/classroom/classroomMdMergerContextGen/classroomMdMergerContextGen.agent";
import { runSummarySynthesizer } from "../agents/classroom/summarySynthesizer/summarySynthesizer.agent";
import { runWorkMeeting } from "../agents/workMeeting/workMeeting/workMeeting.agent";
import { runMeetingSummarizer } from "../agents/workMeeting/meetingSummarizer/meetingSummarizer.agent";
import { runToDoListGen } from "../agents/workMeeting/toDoListGen/toDoListGen.agent";
import { runWorkMeetingTechResearcher } from "../agents/workMeeting/workMeetingTechResearcher/workMeetingTechResearcher.agent";
import { runWorkMeetingImportantDatesCollector } from "../agents/workMeeting/workMeetingImportantDatesCollector/workMeetingImportantDatesCollector.agent";
import { runWorkMeetingReminderSetter } from "../agents/workMeeting/workMeetingReminderSetter/workMeetingReminderSetter.agent";
import { runWorkMeetingManager } from "../agents/workMeeting/workMeetingManager/workMeetingManager.agent";
import { runWorkMeetingMdMergerContextGen } from "../agents/workMeeting/workMeetingMdMergerContextGen/workMeetingMdMergerContextGen.agent";
import { runBrainstorming } from "../agents/brainstorming/brainstorming/brainstorming.agent";
import { runSummaryGen } from "../agents/brainstorming/summaryGen/summaryGen.agent";
import { runBrainstormingTechResearcher } from "../agents/brainstorming/brainstormingTechResearcher/brainstormingTechResearcher.agent";
import { runSimilarProductsResearcher } from "../agents/brainstorming/similarProductsResearcher/similarProductsResearcher.agent";
import { runSuggestion } from "../agents/brainstorming/suggestion/suggestion.agent";
import { runBrainstormingManager } from "../agents/brainstorming/brainstormingManager/brainstormingManager.agent";
import { runBrainstormingMdMergerContextGen } from "../agents/brainstorming/brainstormingMdMergerContextGen/brainstormingMdMergerContextGen.agent";
import { runDayToDayClassifier } from "../agents/dayToDay/dayToDayClassifier/dayToDayClassifier.agent";
import { runSummarizer } from "../agents/dayToDay/summarizer/summarizer.agent";
import { runNoteTaker } from "../agents/dayToDay/noteTaker/noteTaker.agent";
import { runMedicineResearch } from "../agents/dayToDay/medicineResearch/medicineResearch.agent";
import { runDayToDaySummaryGen } from "../agents/dayToDay/dayToDaySummaryGen/dayToDaySummaryGen.agent";
import { runThingsToRemember } from "../agents/dayToDay/thingsToRemember/thingsToRemember.agent";
import { runListMaker } from "../agents/dayToDay/listMaker/listMaker.agent";
import { runDayToDayManager } from "../agents/dayToDay/dayToDayManager/dayToDayManager.agent";
import { runDayToDayMdMergerContextGen } from "../agents/dayToDay/dayToDayMdMergerContextGen/dayToDayMdMergerContextGen.agent";

import type { AgentNodeResult, MainStateType } from "./state";
import type { NodeName } from "./nodeNames";

type AgentNode = (state: MainStateType) => Promise<AgentNodeResult>;
export const agentNodeRegistry: Record<NodeName, AgentNode> = {
    listenerNode: runListener,
    classifierNode: runClassifier,
    classroomContextNode: runClassroomContext,
    workMeetingContextNode: runWorkMeetingContext,
    classroomAgent: runClassroom,
    notesGenAgent: runNotesGen,
    classOverviewGenAgent: runClassOverviewGen,
    lectureSummaryGenAgent: runLectureSummaryGen,
    relatedFormulaDerivationProviderAgent: runRelatedFormulaDerivationProvider,
    importantConceptsExplainerAgent: runImportantConceptsExplainer,
    infographicGeneratorAgent: runInfographicGenerator,
    mindmapGenAgent: runMindmapGen,
    flashcardGenAgent: runFlashcardGen,
    flowchartGenAgent: runFlowchartGen,
    graphGenAgent: runGraphGen,
    resourceGathererAgent: runResourceGatherer,
    videoResourceResearchAgent: runVideoResourceResearch,
    textResourceResearchAgent: runTextResourceResearch,
    classroomImportantDatesCollectorAgent: runClassroomImportantDatesCollector,
    classroomReminderSetterAgent: runClassroomReminderSetter,
    classroomManagerAgent: runClassroomManager,
    classroomMdMergerContextGenAgent: runClassroomMdMergerContextGen,
    summarySynthesizerAgent: runSummarySynthesizer,
    workMeetingAgent: runWorkMeeting,
    meetingSummarizerAgent: runMeetingSummarizer,
    toDoListGenAgent: runToDoListGen,
    workMeetingTechResearcherAgent: runWorkMeetingTechResearcher,
    workMeetingImportantDatesCollectorAgent: runWorkMeetingImportantDatesCollector,
    workMeetingReminderSetterAgent: runWorkMeetingReminderSetter,
    workMeetingManagerAgent: runWorkMeetingManager,
    workMeetingMdMergerContextGenAgent: runWorkMeetingMdMergerContextGen,
    brainstormingAgent: runBrainstorming,
    summaryGenAgent: runSummaryGen,
    brainstormingTechResearcherAgent: runBrainstormingTechResearcher,
    similarProductsResearcherAgent: runSimilarProductsResearcher,
    suggestionAgent: runSuggestion,
    brainstormingManagerAgent: runBrainstormingManager,
    brainstormingMdMergerContextGenAgent: runBrainstormingMdMergerContextGen,
    dayToDayClassifierAgent: runDayToDayClassifier,
    summarizerAgent: runSummarizer,
    noteTakerAgent: runNoteTaker,
    medicineResearchAgent: runMedicineResearch,
    dayToDaySummaryGenAgent: runDayToDaySummaryGen,
    thingsToRememberAgent: runThingsToRemember,
    listMakerAgent: runListMaker,
    dayToDayManagerAgent: runDayToDayManager,
    dayToDayMdMergerContextGenAgent: runDayToDayMdMergerContextGen,
};
