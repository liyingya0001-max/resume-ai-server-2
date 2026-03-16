/**
 * Resume Parser Service
 *
 * This service handles parsing of resume files (PDF and DOCX)
 * into plain text for AI analysis.
 */

const pdf = require('pdf-parse');
const mammoth = require('mammoth');
const fs = require('fs');

/**
 * Parse a resume file based on its MIME type
 * @param {string} filePath - Path to the uploaded file
 * @param {string} mimeType - MIME type of the file
 * @returns {Promise<string>} - Extracted text
 */
async function parseResume(filePath, mimeType) {
  try {
    let text = '';

    if (mimeType === 'application/pdf') {
      text = await parsePDF(filePath);
    } else if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      text = await parseDOCX(filePath);
    } else {
      throw new Error('Unsupported file type. Please upload PDF or DOCX.');
    }

    // Clean up the extracted text
    return cleanText(text);

  } catch (error) {
    console.error('Error parsing resume:', error.message);
    throw new Error(`Failed to parse resume: ${error.message}`);
  }
}

/**
 * Parse PDF file
 * @param {string} filePath - Path to PDF file
 * @returns {Promise<string>} - Extracted text
 */
async function parsePDF(filePath) {
  try {
    const dataBuffer = fs.readFileSync(filePath);
    const data = await pdf(dataBuffer);
    return data.text;
  } catch (error) {
    console.error('PDF parsing error:', error.message);
    throw new Error('Failed to parse PDF file');
  }
}

/**
 * Parse DOCX file
 * @param {string} filePath - Path to DOCX file
 * @returns {Promise<string>} - Extracted text
 */
async function parseDOCX(filePath) {
  try {
    const result = await mammoth.extractRawText({ path: filePath });
    return result.value;
  } catch (error) {
    console.error('DOCX parsing error:', error.message);
    throw new Error('Failed to parse DOCX file');
  }
}

/**
 * Clean up extracted text
 * @param {string} text - Raw text
 * @returns {string} - Cleaned text
 */
function cleanText(text) {
  if (!text) return '';

  let cleaned = text;

  // Remove multiple newlines (keep max 2)
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n');

  // Remove multiple spaces
  cleaned = cleaned.replace(/[ \t]{2,}/g, ' ');

  // Remove leading/trailing whitespace from each line
  cleaned = cleaned.split('\n').map(line => line.trim()).join('\n');

  // Remove empty lines at the beginning and end
  cleaned = cleaned.trim();

  return cleaned;
}

module.exports = {
  parseResume,
  parsePDF,
  parseDOCX,
  cleanText
};
