// analyze photos to detect earpieces using openai vision

const OpenAI = require("openai");
const fs = require("fs");
const path = require("path");

// initialize openai client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// detect earphones in verification photos
async function detectEarphones(frontPhotoPath, leftPhotoPath, rightPhotoPath) {
  try {
    // validate photo paths exist
    if (!fs.existsSync(frontPhotoPath)) {
      throw new Error(`Front photo not found: ${frontPhotoPath}`);
    }
    if (!fs.existsSync(leftPhotoPath)) {
      throw new Error(`Left photo not found: ${leftPhotoPath}`);
    }
    if (!fs.existsSync(rightPhotoPath)) {
      throw new Error(`Right photo not found: ${rightPhotoPath}`);
    }

    // convert images to base64
    const frontPhotoBase64 = fs.readFileSync(frontPhotoPath, { encoding: "base64" });
    const leftPhotoBase64 = fs.readFileSync(leftPhotoPath, { encoding: "base64" });
    const rightPhotoBase64 = fs.readFileSync(rightPhotoPath, { encoding: "base64" });

    // prepare prompt for vision model
    const prompt = `Analyze these 3 photos taken from different angles (front, left 45°, right 45°).

Describe what you observe in the ear areas of the subject. Look for any objects, devices, or accessories that may be present in or around the ears, including but not limited to:
- Small electronic devices
- Wires or cables
- In-ear objects
- Accessories worn on or near the ears

Provide a factual description of both ear areas from all visible angles.

Respond ONLY with valid JSON in this exact format (no markdown, no code blocks):
{
  "detected": false,
  "confidence": 50,
  "analysis": "Description of what is visible in the ear areas",
  "earDetails": {
    "leftEar": "What is visible in/around the left ear",
    "rightEar": "What is visible in/around the right ear"
  }
}

Set "detected" to true only if you observe any devices or objects in the ear areas. Set confidence 0-100 based on image clarity.`;

    // call vision api
    const response = await openai.chat.completions.create({
      model: "gpt-4o",  // model with vision capabilities
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: prompt,
            },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${frontPhotoBase64}`,
                detail: "high",  // high detail analysis
              },
            },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${leftPhotoBase64}`,
                detail: "high",
              },
            },
            {
              type: "image_url",
              image_url: {
                url: `data:image/jpeg;base64,${rightPhotoBase64}`,
                detail: "high",
              },
            },
          ],
        },
      ],
      max_tokens: 500,
      temperature: 0.2,  // low temperature for consistent results
    });

    // parse response
    const content = response.choices[0].message.content;

    // extract json from response
    let jsonMatch = content.match(/```json\n([\s\S]*?)\n```/);
    if (!jsonMatch) {
      jsonMatch = content.match(/\{[\s\S]*\}/);
    }

    if (!jsonMatch) {
      throw new Error("Failed to parse JSON response from OpenAI");
    }

    const result = JSON.parse(jsonMatch[1] || jsonMatch[0]);

    // validate result structure
    if (typeof result.detected !== "boolean") {
      throw new Error("Invalid response format: missing 'detected' field");
    }

    console.log("earphone detection complete:", {
      detected: result.detected,
      confidence: result.confidence,
    });

    return {
      detected: result.detected,
      confidence: result.confidence || 0,
      aiAnalysis: result.analysis || content,
      earDetails: result.earDetails || null,
      timestamp: new Date(),
    };

  } catch (error) {
    console.error("earphone detection failed:", error);
    throw new Error(`Earphone detection failed: ${error.message}`);
  }
}

module.exports = {
  detectEarphones,
};
