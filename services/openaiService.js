const OpenAI = require("openai");

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// filter and score cv using openai model
exports.filterCVWithAI = async (cvText, position) => {
  try {
    // step 1: extract thresholds from position

    // get hr configured thresholds or use defaults
    const approvalThreshold =
      position.filteringCriteria?.autoApprovalThreshold || 80;
    const rejectionThreshold =
      position.filteringCriteria?.autoRejectionThreshold || 60;

    console.log(`\nanalyzing cv with openai for position: ${position.title}`);
    console.log(`   thresholds: approve >=${approvalThreshold}%, reject <=${rejectionThreshold}%`);

    // prompt tells openai what to do
    const prompt = buildCVFilteringPrompt(
      cvText,
      position,
      approvalThreshold,
      rejectionThreshold
    );

    // step 3: call openai api

    const completion = await openai.chat.completions.create({
      model: "gpt-4o", // latest model

      messages: [
        {
          role: "system",
          content: "You are an expert HR CV filtering system. You analyze CVs objectively and provide structured evaluations in JSON format.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0,
      max_tokens: 1000,
    });

    // step 4: parse openai response

    const responseText = completion.choices[0].message.content;
    const evaluation = JSON.parse(responseText);

    // log token usage for cost tracking
    console.log(`   analysis complete`);
    console.log(`   score: ${evaluation.score}/100`);
    console.log(`   tokens used: ${completion.usage.total_tokens}`);
    console.log(`   estimated cost: $${(completion.usage.total_tokens * 0.000005).toFixed(6)}`);

    // step 5: return structured result

    return {
      score: evaluation.score,
      recommendation: evaluation.recommendation,
      reasoning: evaluation.reasoning,
      matchedSkills: evaluation.matchedSkills || [],
      experienceYears: evaluation.experienceYears || 0,
      educationMatch: evaluation.educationMatch || false,
      strengths: evaluation.strengths || [],
      weaknesses: evaluation.weaknesses || [],
      // contact information extracted from cv
      contactInfo: {
        name: evaluation.contactInfo?.name || "Name not found",
        email: evaluation.contactInfo?.email || "email-not-found@example.com",
        phone: evaluation.contactInfo?.phone || "Phone not found",
      },
    };

  } catch (error) {
    // error handling: if openai fails fallback to manual review

    console.error("openai cv filtering error:", error.message);

    // return safe fallback data that forces manual review
    return {
      score: 0,
      recommendation: "review",
      reasoning: `OpenAI analysis failed: ${error.message}. Manual review required.`,
      matchedSkills: [],
      experienceYears: 0,
      educationMatch: false,
      strengths: [],
      weaknesses: ["Analysis failed - please review manually"],
      contactInfo: {
        name: "Analysis failed - check CV manually",
        email: "extraction-failed@example.com",
        phone: "Check CV manually",
      },
    };
  }
};

// prompt builder function

// build detailed prompt for openai to analyze cv
function buildCVFilteringPrompt(cvText, position, approvalThreshold, rejectionThreshold) {
  return `
You are an expert HR CV filtering system. Analyze this CV against the job requirements and provide a detailed evaluation.

JOB POSITION DETAILS

TITLE: ${position.title}
LOCATION: ${position.location}
JOB TYPE: ${position.jobType}
EXPERIENCE REQUIRED: ${position.experienceRequired} years

JOB DESCRIPTION:
${position.description}

REQUIREMENTS:
${position.requirements}

FILTERING THRESHOLDS (Set by HR)

- Auto-approve if score >= ${approvalThreshold}%
- Auto-reject if score <= ${rejectionThreshold}%
- Manual review if score is between ${rejectionThreshold}% and ${approvalThreshold}%

CANDIDATE CV TEXT

${cvText}

ANALYSIS INSTRUCTIONS

1. Score the CV from 0-100 based on:
   - Skills & Hands-on Experience (50%) - Technical skills gained from working on previous projects/companies, practical application of required technologies
   - Industry & Role Experience (25%) - Relevant industry background, similar job titles, related projects and responsibilities
   - Education & Qualifications (15%) - Degrees, certifications, formal training
   - Overall Fit (10%) - Career trajectory, growth potential, cultural alignment

2. Determine recommendation:
   - "approve" if score >= ${approvalThreshold}
   - "reject" if score <= ${rejectionThreshold}
   - "review" if score is between thresholds

3. Provide detailed reasoning for the score

4. List all technical skills found in CV that match job requirements

5. Estimate years of relevant experience

6. Check if education matches requirements

7. List candidate's strengths for this role

8. List candidate's weaknesses or gaps

9. **IMPORTANT: Extract candidate's contact information:**
   - Full name (look for name at top of CV, in header, or contact section)
   - Email address (look for email in contact section or throughout CV)
   - Phone number (look for phone/mobile number in contact section)

REQUIRED JSON RESPONSE FORMAT

{
  "score": 0-100,
  "recommendation": "approve" | "review" | "reject",
  "reasoning": "Detailed 2-3 sentence explanation of why this score was given",
  "matchedSkills": ["skill1", "skill2", "skill3"],
  "experienceYears": number,
  "educationMatch": true or false,
  "strengths": ["strength1", "strength2"],
  "weaknesses": ["weakness1", "weakness2"],
  "contactInfo": {
    "name": "Full name of candidate",
    "email": "candidate@email.com",
    "phone": "+1234567890 or format found in CV"
  }
}

Provide ONLY the JSON response, no additional text.
`.trim();
}

// export note

// this service is imported in controllers/cv.js
