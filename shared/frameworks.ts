// One framework file per version of the app. The server picks one with the
// FRAMEWORK secret (MA, NC, or NATIONAL); MA is the default.

export type FrameworkId = "MA" | "NC" | "NATIONAL";

export interface Indicator {
  code: string;
  name: string;
}

export interface Framework {
  id: FrameworkId;
  appName: string;
  /** Who the principal is, for the prompts: "a Massachusetts principal". */
  principal: string;
  /** Full rubric name for the prompts. */
  rubric: string;
  /** Short rubric name for the prompts, like "DESE". */
  rubricShort: string;
  /** What one rubric item is called: indicator, element, or standard. */
  unit: string;
  unitPlural: string;
  /** How the write-up structure is described to the AI. */
  writeUp: string;
  indicators: Indicator[];
  /** Shown in the sidebar without clicking "show more". */
  main: string[];
  showMoreLabel: string;
  defaults: string[];
  /** Performance levels, lowest to highest. */
  levels: string[];
  /** Index in levels from which a rating counts as meeting the bar (for color). */
  proficientFrom: number;
  /** An example label for the prompts, like "II-A Instruction". */
  example: string;
  /** Extra wording rule for this version, if any. */
  wordingRule?: string;
}

export const MAX_INDICATORS = 3;

// DESE Model Classroom Teacher Rubric (June 2024), used as written.
// https://www.doe.mass.edu/edeval/rubrics/teacher-rubric.pdf
const NO_EQUITY_WORDS = "Don't use the words \"equity,\" \"equitable,\" or \"inequitable.\" Say what you mean in terms of access, participation, and opportunity to learn.";

const MA: Framework = {
  id: "MA",
  appName: "MA Full Circle Observation",
  principal: "a Massachusetts principal",
  rubric: "the DESE Model Classroom Teacher Rubric (June 2024), used as written",
  rubricShort: "DESE",
  unit: "indicator",
  unitPlural: "indicators",
  writeUp: "the claim, evidence, impact, judgment structure from the Skillful Leader approach",
  indicators: [
    { code: "I-A", name: "Curriculum and Planning" },
    { code: "I-B", name: "Assessment" },
    { code: "I-C", name: "Analysis" },
    { code: "II-A", name: "Instruction" },
    { code: "II-B", name: "Learning Environment" },
    { code: "II-C", name: "Student Learning" },
    { code: "III-A", name: "Communication" },
    { code: "III-B", name: "Engagement" },
    { code: "III-C", name: "Collaboration" },
    { code: "IV-A", name: "Reflective Practice and Professional Growth" },
    { code: "IV-B", name: "Shared Responsibility, Collaboration, and Decision-Making" },
    { code: "IV-C", name: "Professional Responsibilities" },
  ],
  main: ["I-A", "I-B", "I-C", "II-A", "II-B", "II-C"],
  showMoreLabel: "Show Standards III and IV",
  defaults: ["II-A", "II-B"],
  levels: ["Unsatisfactory", "Needs Improvement", "Proficient", "Exemplary"],
  proficientFrom: 2,
  example: "II-A Instruction",
};

// North Carolina Teacher Evaluation Process (NCEES), Standards I to V and their elements.
// Standard VI is student growth data, not observation, so it is left out.
const NC: Framework = {
  id: "NC",
  appName: "NC Full Circle Observation",
  principal: "a North Carolina principal",
  rubric: "the Rubric for Evaluating North Carolina Teachers in the North Carolina Educator Evaluation System (NCEES)",
  rubricShort: "NCEES",
  unit: "element",
  unitPlural: "elements",
  writeUp: "a claim, evidence, impact, and judgment structure",
  indicators: [
    { code: "Ia", name: "Lead in the classroom" },
    { code: "Ib", name: "Demonstrate leadership in the school" },
    { code: "Ic", name: "Lead the teaching profession" },
    { code: "Id", name: "Advocate for schools and students" },
    { code: "Ie", name: "Demonstrate high ethical standards" },
    { code: "IIa", name: "Provide a nurturing environment for each child" },
    { code: "IIb", name: "Embrace diversity in the school and the world" },
    { code: "IIc", name: "Treat students as individuals" },
    { code: "IId", name: "Adapt teaching for students with special needs" },
    { code: "IIe", name: "Work collaboratively with families" },
    { code: "IIIa", name: "Align instruction with the NC Standard Course of Study" },
    { code: "IIIb", name: "Know the content of their teaching specialty" },
    { code: "IIIc", name: "Recognize the interconnectedness of content areas" },
    { code: "IIId", name: "Make instruction relevant to students" },
    { code: "IVa", name: "Know how students learn and develop" },
    { code: "IVb", name: "Plan instruction appropriate for their students" },
    { code: "IVc", name: "Use a variety of instructional methods" },
    { code: "IVd", name: "Integrate and use technology in instruction" },
    { code: "IVe", name: "Help students think critically and solve problems" },
    { code: "IVf", name: "Help students work in teams and lead" },
    { code: "IVg", name: "Communicate effectively" },
    { code: "IVh", name: "Use a variety of methods to assess learning" },
    { code: "Va", name: "Analyze student learning" },
    { code: "Vb", name: "Link professional growth to professional goals" },
    { code: "Vc", name: "Function effectively in a complex, dynamic environment" },
  ],
  main: ["IIa", "IIc", "IId", "IIId", "IVc", "IVe", "IVh"],
  showMoreLabel: "Show all elements",
  defaults: ["IIa", "IVc"],
  levels: ["Not Demonstrated", "Developing", "Proficient", "Accomplished", "Distinguished"],
  proficientFrom: 2,
  example: "IIa Provide a nurturing environment for each child",
  wordingRule: NO_EQUITY_WORDS,
};

// InTASC Model Core Teaching Standards (CCSSO), a general set any state can map to.
const NATIONAL: Framework = {
  id: "NATIONAL",
  appName: "National Full Circle Observation",
  principal: "a school principal",
  rubric: "the InTASC Model Core Teaching Standards, used as a general framework that most state and district rubrics map to",
  rubricShort: "InTASC",
  unit: "standard",
  unitPlural: "standards",
  writeUp: "a claim, evidence, impact, and judgment structure",
  indicators: [
    { code: "S1", name: "Learner Development" },
    { code: "S2", name: "Learning Differences" },
    { code: "S3", name: "Learning Environments" },
    { code: "S4", name: "Content Knowledge" },
    { code: "S5", name: "Application of Content" },
    { code: "S6", name: "Assessment" },
    { code: "S7", name: "Planning for Instruction" },
    { code: "S8", name: "Instructional Strategies" },
    { code: "S9", name: "Professional Learning and Ethical Practice" },
    { code: "S10", name: "Leadership and Collaboration" },
  ],
  main: ["S2", "S3", "S5", "S6", "S8"],
  showMoreLabel: "Show all ten standards",
  defaults: ["S3", "S8"],
  levels: ["Beginning", "Developing", "Proficient", "Distinguished"],
  proficientFrom: 2,
  example: "S3 Learning Environments",
  wordingRule: NO_EQUITY_WORDS,
};

export const FRAMEWORKS: Record<FrameworkId, Framework> = { MA, NC, NATIONAL };

export function getFramework(id: string | undefined | null): Framework {
  const key = (id ?? "").trim().toUpperCase();
  return key in FRAMEWORKS ? FRAMEWORKS[key as FrameworkId] : MA;
}

export function indicatorLabel(fw: Framework, code: string): string {
  const found = fw.indicators.find(i => i.code === code);
  return found ? `${found.code} ${found.name}` : code;
}
