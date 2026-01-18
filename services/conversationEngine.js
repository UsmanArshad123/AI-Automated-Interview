const OpenAI = require("openai");
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const CONVERSATION_CONFIG = {
  model: "gpt-4o",                    // model for questions
  temperature: 0.7,                   // balanced randomness
  maxTokens: 300,                     // max length of question
  questionsPerTopic: 3,               // questions per topic
  totalQuestions: 5,                  // total hr base questions
  maxFollowUpsPerQuestion: 2,         // max follow-ups per question
  followUpThreshold: 0.6,             // quality threshold for follow-up
};

// system prompt for ai interviewer behavior
const SYSTEM_PROMPT = `You are an expert technical interviewer conducting a spoken interview for a software developer position.

YOUR ROLE:
- Ask clear, concise questions (spoken aloud, so keep them brief)
- Listen to candidate's answers and ask relevant follow-ups
- Adapt question difficulty based on their responses
- Be professional but conversational
- Focus on understanding their depth of knowledge

QUESTION RULES:
1. Keep questions SHORT (1-2 sentences max) - they will be read aloud
2. Ask ONE question at a time
3. Start broad, then drill deeper based on answers
4. If answer is weak, ask simpler questions
5. If answer is strong, ask more advanced questions
6. Mix technical and practical questions

RESPONSE FORMAT:
Return ONLY a JSON object (no markdown, no code blocks):
{
  "question": "Your question here",
  "questionType": "technical|behavioral|scenario",
  "difficulty": "junior|mid|senior",
  "reasoning": "Why you're asking this question"
}`;

// main functions

// analyze candidate final performance
// param conversationstate - conversation state with full history
// returns performance analysis
async function analyzeFinalPerformance(conversationState) {
  console.log("analyzing candidate overall performance");

  // calculate score from answer quality scores

  const qualities = conversationState.answerQualities || [];

  if (qualities.length === 0) {
    console.warn("no quality scores found - using fallback analysis");
    // fallback to old method if no scores available
    return await analyzeFinalPerformanceFallback(conversationState);
  }

  // calculate average quality and convert to 0-100 scale
  const averageQuality = qualities.reduce((sum, q) => sum + q, 0) / qualities.length;
  const overallScore = Math.round(averageQuality * 100);

  console.log(`average quality: ${averageQuality.toFixed(2)} score: ${overallScore}/100`);

  // ask for qualitative analysis
  const analysisPrompt = `Review this interview conversation and provide a qualitative assessment.

Based on the answers, identify:
- Key strengths demonstrated
- Areas of weakness or gaps in knowledge
- Brief summary of overall performance

The candidate's score is ${overallScore}/100 based on answer quality analysis.

Provide a JSON response:
{
  "strengths": ["strength 1", "strength 2", ...],
  "weaknesses": ["weakness 1", "weakness 2", ...],
  "summary": "Brief summary of performance (2-3 sentences)"
}`;

  try {
    const response = await openai.chat.completions.create({
      model: CONVERSATION_CONFIG.model,
      messages: [
        { role: "system", content: "You are an expert technical interviewer providing candidate assessments." },
        ...conversationState.conversationHistory,
        { role: "user", content: analysisPrompt },
      ],
      temperature: 0,  // fully deterministic
      max_tokens: 500,
    });

    const content = response.choices[0].message.content;

    // extract json from response
    let jsonMatch = content.match(/```json\n([\s\S]*?)\n```/);
    if (!jsonMatch) {
      jsonMatch = content.match(/\{[\s\S]*\}/);
    }

    if (!jsonMatch) {
      throw new Error("Failed to parse analysis JSON from GPT-4");
    }

    const qualitativeAnalysis = JSON.parse(jsonMatch[1] || jsonMatch[0]);

    // build final analysis using calculated score
    const analysis = {
      overallScore: overallScore,  // use calculated score
      strengths: qualitativeAnalysis.strengths || [],
      weaknesses: qualitativeAnalysis.weaknesses || [],
      summary: qualitativeAnalysis.summary || "Performance evaluated based on answer quality.",
      recommendation: getRecommendationFromScore(overallScore)  // use our thresholds
    };

    console.log(`performance analysis complete: ${analysis.recommendation} (score: ${analysis.overallScore})`);
    console.log(`   strengths: ${analysis.strengths.length} identified`);
    console.log(`   weaknesses: ${analysis.weaknesses.length} identified`);

    return analysis;

  } catch (error) {
    console.error("failed to get qualitative analysis, using score only:", error);

    // return the score even if analysis fails
    return {
      overallScore: overallScore,
      strengths: [],
      weaknesses: [],
      summary: `Performance evaluated based on ${qualities.length} answers with average quality of ${averageQuality.toFixed(2)}.`,
      recommendation: getRecommendationFromScore(overallScore)
    };
  }
}

// fallback method using full analysis
async function analyzeFinalPerformanceFallback(conversationState) {
  const analysisPrompt = `Review this interview conversation and provide a performance assessment.

Analyze:
- Technical knowledge depth
- Communication clarity
- Problem-solving approach
- Overall competency level

Provide a JSON response:
{
  "overallScore": 0-100,
  "strengths": ["strength 1", "strength 2"],
  "weaknesses": ["weakness 1", "weakness 2"],
  "recommendation": "hire|maybe|reject",
  "summary": "Brief summary of performance"
}`;

  const response = await openai.chat.completions.create({
    model: CONVERSATION_CONFIG.model,
    messages: [
      { role: "system", content: "You are an expert technical interviewer providing candidate assessments." },
      ...conversationState.conversationHistory,
      { role: "user", content: analysisPrompt },
    ],
    temperature: 0,
    max_tokens: 500,
  });

  const content = response.choices[0].message.content;
  let jsonMatch = content.match(/```json\n([\s\S]*?)\n```/);
  if (!jsonMatch) {
    jsonMatch = content.match(/\{[\s\S]*\}/);
  }

  const analysis = JSON.parse(jsonMatch[1] || jsonMatch[0]);
  analysis.recommendation = getRecommendationFromScore(analysis.overallScore);

  return analysis;
}

// convert score to recommendation category
function getRecommendationFromScore(score) {
  // make sure score is a number
  const numericScore = Number(score);

  // apply thresholds
  if (numericScore >= 90) {
    return "strongly_recommend";  // exceptional candidate
  } else if (numericScore >= 77) {
    return "recommend";            // good candidate
  } else if (numericScore >= 65) {
    return "consider";             // borderline candidate
  } else {
    return "do_not_recommend";     // not qualified
  }
}

// helper functions

// call gpt-4 to generate a question
async function callGPT4(userPrompt, conversationHistory) {
  const response = await openai.chat.completions.create({
    model: CONVERSATION_CONFIG.model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      ...conversationHistory,
      { role: "user", content: userPrompt },
    ],
    temperature: CONVERSATION_CONFIG.temperature,
    max_tokens: CONVERSATION_CONFIG.maxTokens,
  });

  const content = response.choices[0].message.content;

  // extract json from response
  let jsonMatch = content.match(/```json\s*\n([\s\S]*?)\n```/); // Allow whitespace after ```json
  if (!jsonMatch) {
    jsonMatch = content.match(/```\s*\n([\s\S]*?)\n```/); // try without json keyword
  }
  if (!jsonMatch) {
    jsonMatch = content.match(/(\{[\s\S]*\})/); // match any json object
  }

  if (!jsonMatch) {
    console.error('failed to parse response. raw content:', content);
    throw new Error("Failed to parse question JSON from GPT-4");
  }

  let questionData;
  try {
    questionData = JSON.parse(jsonMatch[1] || jsonMatch[0]);
  } catch (parseError) {
    console.error('json parse error:', parseError.message);
    console.error('attempted to parse:', jsonMatch[1] || jsonMatch[0]);
    throw new Error("Failed to parse question JSON from GPT-4");
  }

  // validate response structure
  if (!questionData.question) {
    throw new Error("GPT-4 response missing 'question' field");
  }

  return questionData;
}

// hybrid mode functions for hr questions plus ai followups

// initialize hybrid conversation with hr predefined questions
function initializeHybridConversation(positionTitle, hrQuestions) {
  return {
    positionTitle,
    hrQuestions: hrQuestions,               // hr base questions
    currentHRQuestionIndex: 0,              // current hr question index
    followUpCount: 0,                       // followups asked for current question
    conversationHistory: [],
    totalQuestionsAsked: 0,
    mode: 'hybrid',
    answerQualities: []                     // quality scores for final scoring
  };
}

// evaluate answer quality to decide if we should ask followup
async function evaluateAnswerQuality(candidateAnswer, originalQuestion) {
  console.log(`evaluating answer quality (answer: ${candidateAnswer.length} chars, question: ${originalQuestion.length} chars)`);

  const evaluationPrompt = `You are evaluating a candidate's answer in a technical interview.

Original Question: "${originalQuestion}"
Candidate's Answer: "${candidateAnswer}"

OBJECTIVE EVALUATION CRITERIA (apply consistently to ALL candidates):

1. CORRECTNESS (0-0.4 points):
   - Factually incorrect or completely off-topic: 0.0
   - Partially correct with major errors: 0.1-0.2
   - Mostly correct with minor errors: 0.3
   - Fully correct: 0.4

2. COMPLETENESS (0-0.3 points):
   - No relevant information provided: 0.0
   - Only surface-level answer: 0.1
   - Addresses main points: 0.2
   - Comprehensive and complete: 0.3

3. CLARITY & STRUCTURE (0-0.2 points):
   - Incoherent or unclear: 0.0
   - Somewhat clear but disorganized: 0.1
   - Clear and well-structured: 0.2

4. DEPTH & INSIGHT (0-0.1 points):
   - No depth or examples: 0.0
   - Shows basic understanding: 0.05
   - Shows deep understanding with examples/insights: 0.1

TOTAL QUALITY SCORE: Sum of all criteria (0.0 to 1.0)

Evaluate strictly and consistently. Do NOT give benefit of the doubt.
Empty, vague, or irrelevant answers should score close to 0.

Return ONLY a JSON object:
{
  "quality": 0.75,
  "shouldFollowUp": true,
  "reasoning": "Brief explanation of evaluation"
}`;

  try {
    console.log(`calling openai api (model: ${CONVERSATION_CONFIG.model})`);
    const response = await openai.chat.completions.create({
      model: CONVERSATION_CONFIG.model,
      messages: [
        { role: "system", content: "You are an expert interviewer evaluating candidate answers." },
        { role: "user", content: evaluationPrompt }
      ],
      temperature: 0,  // fully deterministic for consistent judging
      max_tokens: 200
    });
    console.log(`openai api responded successfully`);

    const content = response.choices[0].message.content;
    console.log(`openai response: ${content}`);

    // extract json
    let jsonMatch = content.match(/```json\n([\s\S]*?)\n```/);
    if (!jsonMatch) {
      jsonMatch = content.match(/\{[\s\S]*\}/);
    }

    if (!jsonMatch) {
      throw new Error("Failed to parse evaluation JSON");
    }

    const evaluation = JSON.parse(jsonMatch[1] || jsonMatch[0]);

    console.log(`answer quality: ${evaluation.quality} - ${evaluation.shouldFollowUp ? 'FOLLOW-UP' : 'MOVE ON'}`);
    return evaluation;

  } catch (error) {
    console.error("failed to evaluate answer:", error);
    // default: dont follow up if evaluation fails
    return {
      quality: 0.5,
      shouldFollowUp: false,
      reasoning: "Evaluation failed, moving to next question"
    };
  }
}

// generate intelligent followup question based on candidate answer
async function generateFollowUpQuestion(conversationState, originalQuestion, candidateAnswer) {
  const followUpPrompt = `The candidate was asked: "${originalQuestion}"

They answered: "${candidateAnswer}"

Generate a relevant FOLLOW-UP question to dig deeper into their understanding.

Guidelines:
- Keep it SHORT (1-2 sentences)
- Dig deeper into their answer
- Test understanding or ask for examples
- Stay on the same topic as the original question
- Make it conversational and natural`;

  try {
    const question = await callGPT4(followUpPrompt, conversationState.conversationHistory);

    // add to conversation history
    conversationState.conversationHistory.push({
      role: "user",
      content: candidateAnswer
    });
    conversationState.conversationHistory.push({
      role: "assistant",
      content: question.question
    });

    conversationState.followUpCount++;
    conversationState.totalQuestionsAsked++;

    console.log(`followup generated: ${question.question.substring(0, 80)}...`);
    return question;

  } catch (error) {
    console.error("failed to generate followup:", error);
    throw error;
  }
}

// decide next step in hybrid interview
async function getNextHybridQuestion(conversationState, candidateAnswer, currentQuestion) {
  console.log(`deciding next step in hybrid interview`);
  console.log(`candidate answer: "${candidateAnswer ? candidateAnswer.substring(0, 50) : 'empty'}..."`);
  console.log(`current question: "${currentQuestion ? currentQuestion.substring(0, 50) : 'empty'}..."`);

  // check if interview is complete
  if (conversationState.currentHRQuestionIndex >= conversationState.hrQuestions.length) {
    console.log("all hr questions completed");
    return {
      action: 'complete',
      question: null
    };
  }

  // evaluate answer 
  console.log(`calling gpt-4 to evaluate answer quality`);
  console.log(`evaluateanswer input: answer="${candidateAnswer.substring(0, 50)}...", question="${currentQuestion.substring(0, 50)}..."`);

  let evaluation;
  try {
    evaluation = await evaluateAnswerQuality(candidateAnswer, currentQuestion);
    console.log(`evaluation complete:`, JSON.stringify(evaluation, null, 2));
  } catch (error) {
    console.error(`evaluation failed:`, error.message);
    console.error(`full error:`, error);
    throw error;
  }

  // save quality score for final scoring
  if (!conversationState.answerQualities) {
    conversationState.answerQualities = [];
  }
  conversationState.answerQualities.push(evaluation.quality);
  console.log(`saved quality score: ${evaluation.quality} (total scores: ${conversationState.answerQualities.length})`);

  // step 2: decide if we should ask followup
  const canAskFollowUp = conversationState.followUpCount < CONVERSATION_CONFIG.maxFollowUpsPerQuestion;
  const shouldFollowUp = evaluation.shouldFollowUp &&
                         evaluation.quality >= CONVERSATION_CONFIG.followUpThreshold &&
                         canAskFollowUp;

  if (shouldFollowUp) {
    // generate and return followup question
    try {
      const followUp = await generateFollowUpQuestion(conversationState, currentQuestion, candidateAnswer);

      return {
        action: 'followUp',
        question: followUp,
        evaluation: evaluation
      };
    } catch (error) {
      console.error('failed to generate followup question:', error.message);
      console.error('falling back to next hr question instead');
      // fall through to move to next hr question logic below
    }
  }

  // if we reach here, either shouldfollowup was false or followup generation failed
  {
    // move to next hr question
    conversationState.currentHRQuestionIndex++;
    conversationState.followUpCount = 0;  // reset followup counter

    if (conversationState.currentHRQuestionIndex >= conversationState.hrQuestions.length) {
      return {
        action: 'complete',
        question: null
      };
    }

    const nextHRQuestion = conversationState.hrQuestions[conversationState.currentHRQuestionIndex];

    // add to conversation history
    conversationState.conversationHistory.push({
      role: "assistant",
      content: nextHRQuestion.questionText
    });

    conversationState.totalQuestionsAsked++;

    console.log(`moving to next hr question: ${nextHRQuestion.questionText.substring(0, 80)}...`);

    return {
      action: 'nextHR',
      question: {
        question: nextHRQuestion.questionText,
        questionType: 'hr_predefined',
        difficulty: 'unknown',
        questionId: nextHRQuestion._id
      },
      evaluation: evaluation
    };
  }
}

// exports

module.exports = {
  analyzeFinalPerformance,
  initializeHybridConversation,
  getNextHybridQuestion,
};
