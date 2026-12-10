This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## PYQ Analysis and Topic-wise Practice

The student dashboard includes a PYQ explorer backed by the saved question bank.

### Import workflow

1. A teacher/admin uploads one question-paper PDF and records its exam name and paper year.
2. The extraction step keeps the question text, options, subject, topic, marks and source year.
3. The preview is reviewed before saving questions with category `PYQ`.
4. Re-importing the exact same question for the same exam/year returns the existing record rather than inserting a duplicate.

Questions extracted from a PDF are **not automatically treated as verified answer keys**. An extracted answer key is marked as detected, while `answerVerified` remains false until a reviewer checks it.

### Student analysis

The student dashboard can filter saved PYQs by exam and year range. It groups the original saved questions by subject/topic and shows:
- Number of saved questions for each topic
- Per-year distribution within the selected range
- Original question text and options, with exam/year metadata
- Explanations/answers only when the answer has been marked verified

The report counts stored question records. It does not ask a language model to invent frequency statistics or predict future questions.

### Analysis endpoint

`GET /api/ai/pyq-analysis?exam=GATE%20CSE&fromYear=2017&toYear=2026`

Requires a signed-in user. The response is aggregated from records with `category: PYQ`.

**Current limitation:** upload one paper per year and use consistent exam naming (for example, always `GATE CSE`). The extraction step processes up to 24,000 characters per PDF, so long papers may need to be split or processed through an OCR-enabled path. Always review extracted questions and manually verify answer keys before making them visible as correct answers.


## Adaptive Practice Planner

The student dashboard also includes an explainable practice-selection service. It uses saved PYQs and the student's recent completed attempts; it does not call an LLM to choose the questions.

### Ranking rule

For each subject/topic pair, the planner calculates:

`priority = 0.55 × weakness + 0.25 × PYQ_frequency + 0.20 × under_practice`

- **Weakness:** `1 - recent topic accuracy`; topics with no graded history use a neutral cold-start value.
- **PYQ frequency:** topic question count divided by the largest topic count in the selected question bank.
- **Under-practice:** `1 / (1 + ln(1 + attempts))`.

It then removes question IDs found in the student's last 80 completed attempts, favors difficulty based on observed accuracy, and uses round-robin topic selection to spread a session across topics. A topic cap is adjusted to the number of available topics so the requested session size can still be filled when possible.

### Endpoint

`GET /api/ai/adaptive-practice?exam=GATE%20CSE&limit=10`

Optional filters: `subject`; valid limit is 5–20. Only authenticated students can request a plan.

The response includes topic scores, the reason for each recommendation, the scoring weights and the selected question records. It never returns answer keys in bulk. When a student requests a solution, `GET /api/ai/adaptive-practice/solution?questionId=<id>` checks that the question is a saved PYQ with `answerVerified: true` before returning its answer and explanation.

### Tests

Run the focused service tests with:

```bash
npm test -- --runInBand AdaptivePracticeService.spec.ts
```

The scoring weights are initial product heuristics and should be evaluated against real learner outcomes before being tuned. They are not model-trained parameters or a claim that the planner improves exam scores.

