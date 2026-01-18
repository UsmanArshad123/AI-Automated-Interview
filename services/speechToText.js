// realtime audio transcription using deepgram

const { createClient } = require("@deepgram/sdk");
const fs = require("fs");

// initialize deepgram client
const deepgram = createClient(process.env.DEEPGRAM_API_KEY);

// transcribe audio file using deepgram with retry logic
async function transcribeAudio(audioFilePath, maxRetries = 3) {
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      if (attempt > 1) {
        const delay = Math.min(1000 * Math.pow(2, attempt - 1), 5000); // exponential backoff: 2s, 4s, 5s
        console.log(`retry attempt ${attempt}/${maxRetries} after ${delay}ms`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }

      // read audio file
      const audioBuffer = fs.readFileSync(audioFilePath);

      // call deepgram prerecorded api
      const { result, error } = await deepgram.listen.prerecorded.transcribeFile(
        audioBuffer,
        {
          model: "nova-2",              // latest and most accurate model
          language: "en",               // english
          smart_format: true,           // auto formatting punctuation capitalization
          punctuate: true,              // add punctuation
          paragraphs: true,             // detect paragraph breaks
          utterances: true,             // timestamp each utterance
          diarize: false,               // dont separate speakers
        }
      );

      if (error) {
        throw new Error(`Deepgram error: ${error.message}`);
      }

      // extract transcript from response
      const transcript = result.results.channels[0].alternatives[0].transcript;
      const confidence = result.results.channels[0].alternatives[0].confidence;
      const words = result.results.channels[0].alternatives[0].words || [];

      console.log(`transcription complete: ${transcript.length} characters, ${confidence.toFixed(2)} confidence`);

      return {
        transcript: transcript,
        confidence: confidence,
        words: words,
        duration: result.metadata.duration,
        fullResult: result,
      };

    } catch (error) {
      lastError = error;
      console.error(`transcription attempt ${attempt}/${maxRetries} failed:`, error.message);

      // if this was the last attempt throw the error
      if (attempt === maxRetries) {
        console.error(`all ${maxRetries} transcription attempts failed`);
        throw new Error(`Failed to transcribe audio after ${maxRetries} attempts: ${error.message}`);
      }
    }
  }

  // this should never be reached but just in case
  throw new Error(`Failed to transcribe audio: ${lastError.message}`);
}

// transcribe audio chunk for live transcription
async function transcribeChunk(audioChunk) {
  try {
    const { result, error } = await deepgram.listen.prerecorded.transcribeFile(
      audioChunk,
      {
        model: "nova-2",
        language: "en",
        smart_format: true,
        punctuate: true,
      }
    );

    if (error) {
      console.error("chunk transcription error:", error);
      return "";
    }

    const transcript = result.results.channels[0].alternatives[0].transcript;
    return transcript;

  } catch (error) {
    console.error("chunk transcription failed:", error);
    return "";
  }
}

module.exports = {
  transcribeAudio,
  transcribeChunk,
};
