const fs = require("fs");
const path = require("path");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");

// extract text from pdf files
const extractFromPDF = async (filePath) => {
  try {
    const dataBuffer = fs.readFileSync(filePath);
    const data = await pdfParse(dataBuffer);
    return data.text;
  } catch (error) {
    console.error("Error extracting PDF text:", error);
    throw new Error("Failed to extract text from PDF");
  }
};

// extract text from word documents
const extractFromWord = async (filePath) => {
  try {
    const result = await mammoth.extractRawText({ path: filePath });
    return result.value;
  } catch (error) {
    console.error("Error extracting Word text:", error);
    throw new Error("Failed to extract text from Word document");
  }
};

// extractss text
const extractTextFromCV = async (filePath) => {
  try {
    const fileExtension = path.extname(filePath).toLowerCase();
    let extractedText = "";

    if (fileExtension === ".pdf") {
      extractedText = await extractFromPDF(filePath);
    } else if (fileExtension === ".doc" || fileExtension === ".docx") {
      extractedText = await extractFromWord(filePath);
    } else {
      throw new Error(`Unsupported file type: ${fileExtension}`);
    }

    // clean up the text
    const cleanedText = extractedText
      .replace(/\s+/g, " ") 
      .replace(/\n+/g, "\n") 
      .trim();

    return cleanedText;
  } catch (error) {
    console.error("Text extraction error:", error);
    throw error;
  }
};

const testExtraction = async (filePath) => {
  try {
    const text = await extractTextFromCV(filePath);
    console.log("Extracted text length:", text.length);
    console.log("First 200 characters:", text.substring(0, 200));
    return text;
  } catch (error) {
    console.error("Test extraction failed:", error);
    return null;
  }
};

module.exports = {
  extractTextFromCV,
  testExtraction,
};
