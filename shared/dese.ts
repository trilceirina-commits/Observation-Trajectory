// DESE Model Classroom Teacher Rubric (June 2024), used as written.
// https://www.doe.mass.edu/edeval/rubrics/teacher-rubric.pdf

export interface Indicator {
  code: string;
  name: string;
  elements: string[];
  observable: "A lot" | "Some" | "Little";
}

export const INDICATORS: Indicator[] = [
  { code: "I-A", name: "Curriculum and Planning", elements: ["Subject Matter Knowledge", "Knowledge of Students", "Curriculum Literacy"], observable: "Some" },
  { code: "I-B", name: "Assessment", elements: ["Purposeful Assessment", "Accessible Assessment"], observable: "A lot" },
  { code: "I-C", name: "Analysis", elements: ["Analysis and Conclusions", "Adjustments to Practice", "Sharing Progress with Students and Families", "Sharing Progress with Colleagues"], observable: "Some" },
  { code: "II-A", name: "Instruction", elements: ["High Expectations and Support", "Engaging Instruction", "Inclusive Instruction"], observable: "A lot" },
  { code: "II-B", name: "Learning Environment", elements: ["Positive Relationships", "Safe Learning Environment", "Collaborative Learning Environment", "Student Ownership of Learning", "Critical Thinking"], observable: "A lot" },
  { code: "II-C", name: "Student Learning", elements: ["Academic Student Outcomes", "Non-Academic Student Outcomes"], observable: "Some" },
  { code: "III-A", name: "Communication", elements: ["Communication with Families"], observable: "Little" },
  { code: "III-B", name: "Engagement", elements: ["Family Engagement"], observable: "Little" },
  { code: "III-C", name: "Collaboration", elements: ["Collaboration on Student Learning and Well-being"], observable: "Little" },
  { code: "IV-A", name: "Reflective Practice and Professional Growth", elements: ["Reflective Practice", "Goal-Setting", "Professional Learning and Growth"], observable: "Some" },
  { code: "IV-B", name: "Shared Responsibility, Collaboration, and Decision-Making", elements: ["Shared Responsibility", "Professional Collaboration", "Decision-Making"], observable: "Little" },
  { code: "IV-C", name: "Professional Responsibilities", elements: ["Judgment", "Professional Responsibilities"], observable: "Little" },
];

export const DEFAULT_INDICATORS = ["II-A", "II-B"];
export const MAX_INDICATORS = 3;

export const LEVELS = ["Unsatisfactory", "Needs Improvement", "Proficient", "Exemplary"];

export function indicatorLabel(code: string): string {
  const found = INDICATORS.find(i => i.code === code);
  return found ? `${found.code} ${found.name}` : code;
}
