import { newAssignment, type Assignment } from "./grading";
export function sampleAssignment(): Assignment {
  const a = newAssignment();
  a.title = "Urban policy · Short response";
  a.course = "POL 201 · Section A";
  a.sample = true;
  a.confirmed = true;
  a.instructions =
    "In 250–400 words, recommend one intervention to improve bus reliability. Explain the problem, use evidence from the provided scenario (bus travel times vary by 12 minutes at peak hours), and discuss a trade-off. This example uses short fictional excerpts to demonstrate the review workflow.";
  a.rubricSource =
    "Argument: 40 points. Evidence: 35 points. Trade-offs and clarity: 25 points.";
  a.criteria = [
    {
      id: "argument",
      name: "Argument & relevance",
      maxPoints: 40,
      description:
        "36–40: A clear, feasible recommendation addressing reliability. 24–35: Relevant but underdeveloped. 0–23: Unclear or unsupported recommendation.",
    },
    {
      id: "evidence",
      name: "Use of evidence",
      maxPoints: 35,
      description:
        "30–35: Accurately integrates the scenario and explains its significance. 18–29: Mentions relevant evidence without fully connecting it. 0–17: Little or no relevant evidence.",
    },
    {
      id: "tradeoffs",
      name: "Trade-offs & clarity",
      maxPoints: 25,
      description:
        "22–25: Discusses a specific trade-off with clear organization. 13–21: Acknowledges limitations but lacks detail. 0–12: No meaningful trade-off or unclear writing.",
    },
  ];
  const papers = [
    {
      name: "Alex Morgan",
      studentId: "S-1001",
      text: "The city should pilot dedicated bus lanes on the most delayed corridor. Peak travel times vary by 12 minutes, making arrivals difficult to predict. Separating buses from traffic would reduce one source of this variability. The pilot would remove some parking, so the city should monitor loading access and compare bus reliability before and after implementation.",
      points: [37, 32, 22],
      summary:
        "A focused recommendation supported by the scenario. Strengthen the evaluation plan by specifying a time period and a reliability metric.",
    },
    {
      name: "Sam Rivera",
      studentId: "S-1002",
      text: "I recommend running more buses. Travel times vary by 12 minutes during the peak period. More service would make waiting easier. It would cost money, but public transit is important.",
      points: [28, 22, 15],
      summary:
        "The recommendation is relevant, but distinguish shorter waits from more reliable travel times. Explain how additional buses address the stated variability and develop the cost trade-off.",
    },
    {
      name: "Taylor Chen",
      studentId: "S-1003",
      text: "Bus priority at traffic lights could make the corridor more predictable. A 12-minute variation in peak travel times suggests riders cannot plan reliably. Giving delayed buses a longer green light may reduce time spent at intersections. However, longer signals could delay cross traffic. A limited pilot should compare variability for buses and delay for other road users.",
      points: [38, 33, 23],
      summary:
        "Clear argument, relevant evidence, and a balanced trade-off. Identify the conditions under which the city should expand or end the pilot.",
    },
  ];
  a.submissions = papers.map((p) => ({
    id: crypto.randomUUID(),
    name: p.name,
    studentId: p.studentId,
    filename: p.name.replaceAll(" ", "_") + ".txt",
    text: p.text,
    status: "proposed",
    result: {
      scores: a.criteria.map((c, i) => ({
        criterionId: c.id,
        points: p.points[i],
        feedback:
          i === 0
            ? "The recommendation addresses the assignment. See the overall feedback for development opportunities."
            : i === 1
              ? "The response refers to the provided travel-time scenario."
              : "Consider how specifically the response explains costs and trade-offs.",
        evidence: i === 0 ? p.text.split(". ")[0] + "." : "",
      })),
      summary: p.summary,
      flags: [],
      model: "Illustrative example · not AI-generated grades",
      gradedAt: new Date().toISOString(),
    },
  }));
  return a;
}
