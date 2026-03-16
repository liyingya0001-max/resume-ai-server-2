/**
 * Word Document Generator Service
 *
 * This service generates Word documents (.docx) from optimized resume data.
 * Uses the 'docx' library for document generation.
 */

const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } = require('docx');

/**
 * Generate a Word document from optimized resume
 * @param {Object} optimizedResume - The optimized resume object
 * @returns {Promise<Buffer>} - Word document as buffer
 */
async function generateWordDocument(optimizedResume) {
  try {
    const resumeText = optimizedResume.text || '';
    const sections = parseResumeSections(resumeText);

    // Create document children
    const children = [];

    // Add Summary
    if (optimizedResume.summary || sections.summary) {
      children.push(
        new Paragraph({
          text: 'Professional Summary',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 400, after: 200 }
        })
      );

      children.push(
        new Paragraph({
          text: optimizedResume.summary || sections.summary,
          spacing: { after: 300 }
        })
      );
    }

    // Add Experience
    if (optimizedResume.experience && optimizedResume.experience.length > 0) {
      children.push(
        new Paragraph({
          text: 'Work Experience',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 400, after: 200 }
        })
      );

      for (const exp of optimizedResume.experience) {
        children.push(
          new Paragraph({
            text: exp,
            spacing: { after: 200 }
          })
        );
      }
    }

    // Add Skills
    if (optimizedResume.skills || sections.skills) {
      children.push(
        new Paragraph({
          text: 'Skills',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 400, after: 200 }
        })
      );

      children.push(
        new Paragraph({
          text: optimizedResume.skills || sections.skills,
          spacing: { after: 300 }
        })
      );
    }

    // Add Education
    if (optimizedResume.education || sections.education) {
      children.push(
        new Paragraph({
          text: 'Education',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 400, after: 200 }
        })
      );

      children.push(
        new Paragraph({
          text: optimizedResume.education || sections.education,
          spacing: { after: 300 }
        })
      );
    }

    // If no structured data, try to parse the raw text
    if (children.length === 0) {
      const lines = resumeText.split('\n').filter(line => line.trim());

      for (const line of lines) {
        // Try to detect headings (all caps or short lines followed by longer content)
        if (line === line.toUpperCase() && line.length < 50) {
          children.push(
            new Paragraph({
              text: line,
              heading: HeadingLevel.HEADING_1,
              spacing: { before: 400, after: 200 }
            })
          );
        } else {
          children.push(
            new Paragraph({
              text: line,
              spacing: { after: 100 }
            })
          );
        }
      }
    }

    // Create the document
    const doc = new Document({
      sections: [{
        properties: {},
        children: children
      }]
    });

    // Generate buffer
    const buffer = await Packer.toBuffer(doc);
    return buffer;

  } catch (error) {
    console.error('Document Generation Error:', error.message);
    throw new Error(`Failed to generate Word document: ${error.message}`);
  }
}

/**
 * Parse resume text into sections
 * @param {string} resumeText - Raw resume text
 * @returns {Object} - Parsed sections
 */
function parseResumeSections(resumeText) {
  const sections = {
    summary: '',
    experience: [],
    skills: '',
    education: ''
  };

  if (!resumeText) return sections;

  const lines = resumeText.split('\n');
  let currentSection = 'summary';

  for (const line of lines) {
    const trimmedLine = line.trim().toLowerCase();

    // Detect section headers
    if (trimmedLine.includes('experience') || trimmedLine.includes('work history')) {
      currentSection = 'experience';
      continue;
    } else if (trimmedLine.includes('skill')) {
      currentSection = 'skills';
      continue;
    } else if (trimmedLine.includes('education') || trimmedLine.includes('academic')) {
      currentSection = 'education';
      continue;
    } else if (trimmedLine.includes('summary') || trimmedLine.includes('objective')) {
      currentSection = 'summary';
      continue;
    }

    // Add content to current section
    if (line.trim()) {
      switch (currentSection) {
        case 'summary':
          sections.summary += (sections.summary ? ' ' : '') + line.trim();
          break;
        case 'experience':
          sections.experience.push(line.trim());
          break;
        case 'skills':
          sections.skills += (sections.skills ? ', ' : '') + line.trim();
          break;
        case 'education':
          sections.education += (sections.education ? '\n' : '') + line.trim();
          break;
      }
    }
  }

  return sections;
}

module.exports = {
  generateWordDocument,
  parseResumeSections
};
