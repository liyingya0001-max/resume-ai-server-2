/**
 * AI Service
 *
 * This service handles all AI-related functionality:
 * - Job Description analysis
 * - Resume analysis and match scoring
 * - Resume optimization
 *
 * IMPORTANT: All API calls go through the backend to protect the API key
 */

const axios = require('axios');

const LLM_API_URL = process.env.LLM_API_URL || 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_LLM_API_KEY = process.env.LLM_API_KEY;
const MODEL = process.env.LLM_MODEL || 'openai/gpt-4o';

/**
 * Call the LLM API (OpenRouter compatible)
 * @param {string} systemPrompt - System prompt
 * @param {string} userPrompt - User prompt
 * @param {boolean} jsonMode - Whether to expect JSON response
 * @param {string} userApiKey - Optional user-provided API key (from frontend)
 * @returns {Promise<string>} - AI response
 */
async function callLLM(systemPrompt, userPrompt, jsonMode = true, userApiKey = null) {
  try {
    // Use user-provided API key if available, otherwise use server-side key
    const apiKey = userApiKey || DEFAULT_LLM_API_KEY;

    if (!apiKey) {
      throw new Error('API key not configured. Please provide an API key.');
    }

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ];

    const requestBody = {
      model: MODEL,
      messages: messages,
      temperature: 0.7,
      max_tokens: 4000
    };

    if (jsonMode) {
      requestBody.response_format = { type: 'json_object' };
    }

    // OpenRouter requires specific headers
    const isOpenRouter = LLM_API_URL.includes('openrouter.ai');
    const headers = {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    };

    if (isOpenRouter) {
      headers['HTTP-Referer'] = process.env.FRONTEND_URL || 'http://localhost:3000';
      headers['X-Title'] = 'AI Resume Optimizer';
    }

    const response = await axios.post(LLM_API_URL, requestBody, {
      headers: headers,
      timeout: 90000 // 90 second timeout for slower models
    });

    // Handle different response formats (OpenAI vs OpenRouter)
    let content = '';
    if (response.data.choices && response.data.choices[0]) {
      content = response.data.choices[0].message.content;
    } else if (response.data.output && response.data.output[0] && response.data.output[0].content) {
      // OpenRouter sometimes returns different format
      content = response.data.output[0].content;
    } else {
      throw new Error('Invalid API response format');
    }

    return content;

  } catch (error) {
    console.error('LLM API Error:', error.message);
    if (error.response) {
      console.error('API Response:', error.response.data);
    }
    throw new Error(`AI service error: ${error.message}`);
  }
}

/**
 * Analyze Job Description
 * Extract role, skills, keywords, and experience level from JD
 * @param {string} jobDescription - The job description text
 * @param {string} userApiKey - Optional user-provided API key
 * @returns {Promise<Object>} - JD analysis result
 */
async function analyzeJobDescription(jobDescription, userApiKey = null) {
  const systemPrompt = `You are an expert AI recruiter with years of experience in talent acquisition and resume screening.
You have deep knowledge of various industries, job roles, and the skills required for different positions.
Your task is to analyze job descriptions and extract key information for resume optimization.`;

  const userPrompt = `Analyze the following job description and extract:

1. **Role**: The exact job title/position
2. **Required Skills**: Technical skills, tools, technologies (as a JSON array)
3. **Keywords**: Important words and phrases that appear frequently (as a JSON array)
4. **Experience Level**: Entry, Mid, Senior, or Lead/Executive
5. **Responsibilities**: Key responsibilities (as a JSON array)

Return ONLY a JSON object with these fields:
{
  "role": "string",
  "skills": ["string"],
  "keywords": ["string"],
  "experienceLevel": "string",
  "responsibilities": ["string"]
}

Job Description:
${jobDescription}`;

  try {
    const response = await callLLM(systemPrompt, userPrompt, true, userApiKey);
    const result = JSON.parse(response);

    return {
      role: result.role || 'Unknown Role',
      skills: result.skills || [],
      keywords: result.keywords || [],
      experienceLevel: result.experienceLevel || 'Not specified',
      responsibilities: result.responsibilities || []
    };
  } catch (error) {
    console.error('JD Analysis Error:', error.message);
    throw new Error(`Failed to analyze job description: ${error.message}`);
  }
}

/**
 * Analyze Resume
 * Compare resume with JD and calculate match score
 * @param {string} resumeText - The resume text
 * @param {Object} jdAnalysis - The JD analysis result
 * @param {string} userApiKey - Optional user-provided API key
 * @returns {Promise<Object>} - Resume analysis result
 */
async function analyzeResume(resumeText, jdAnalysis, userApiKey = null) {
  const systemPrompt = `You are an expert resume analyst. Your job is to:
1. Compare a resume against a job description
2. Calculate a match score (0-100)
3. Identify strengths and gaps
4. Provide improvement suggestions`;

  const userPrompt = `Compare the following resume against this job description:

JOB DESCRIPTION:
- Role: ${jdAnalysis.role}
- Required Skills: ${jdAnalysis.skills.join(', ')}
- Keywords: ${jdAnalysis.keywords.join(', ')}
- Experience Level: ${jdAnalysis.experienceLevel}

RESUME:
${resumeText}

Analyze and return ONLY a JSON object with:
{
  "matchScore": number (0-100),
  "strengths": ["string"] - skills/experience that match the JD,
  "gaps": ["string"] - missing skills/experience,
  "suggestions": ["string"] - specific improvement suggestions
}

Be honest and objective in your assessment.`;

  try {
    const response = await callLLM(systemPrompt, userPrompt, true, userApiKey);
    const result = JSON.parse(response);

    return {
      matchScore: result.matchScore || 0,
      strengths: result.strengths || [],
      gaps: result.gaps || [],
      suggestions: result.suggestions || []
    };
  } catch (error) {
    console.error('Resume Analysis Error:', error.message);
    throw new Error(`Failed to analyze resume: ${error.message}`);
  }
}

/**
 * Optimize Resume
 * Rewrite the resume to better match the job description
 * @param {string} resumeText - Original resume text
 * @param {Object} jdAnalysis - JD analysis result
 * @param {Object} resumeAnalysis - Resume analysis result
 * @param {string} userApiKey - Optional user-provided API key
 * @returns {Promise<Object>} - Optimized resume
 */
async function optimizeResume(resumeText, jdAnalysis, resumeAnalysis, userApiKey = null) {
  const systemPrompt = `You are an expert resume writer. Your task is to optimize resumes to:
1. Better match job descriptions
2. Increase ATS (Applicant Tracking System) pass rates
3. Highlight relevant skills and experience
4. Use STAR format (Situation, Task, Action, Result)

IMPORTANT RULES:
- NEVER fabricate experience or skills that don't exist
- ONLY rewrite and enhance existing content
- Naturally incorporate JD keywords
- Maintain professional tone
- Keep all original information accurate`;

  const userPrompt = `Optimize the following resume to better match this job description:

JOB DESCRIPTION:
- Role: ${jdAnalysis.role}
- Required Skills: ${jdAnalysis.skills.join(', ')}
- Keywords: ${jdAnalysis.keywords.join(', ')}
- Experience Level: ${jdAnalysis.experienceLevel}

CURRENT MATCH SCORE: ${resumeAnalysis.matchScore}/100
STRENGTHS TO HIGHLIGHT: ${resumeAnalysis.strengths.join(', ')}
GAPS TO ADDRESS: ${resumeAnalysis.gaps.join(', ')}

ORIGINAL RESUME:
${resumeText}

Return ONLY a JSON object with the optimized resume in this format:
{
  "summary": "Optimized professional summary",
  "experience": ["Optimized work experience 1", "Optimized work experience 2", ...],
  "skills": "Optimized skills section",
  "education": "Optimized education section (if present)",
  "text": "Full optimized resume as plain text (for Word document generation)"
}

The "text" field should contain the complete optimized resume that can be used to generate a Word document.`;

  try {
    const response = await callLLM(systemPrompt, userPrompt, true, userApiKey);
    const result = JSON.parse(response);

    return {
      summary: result.summary || '',
      experience: result.experience || [],
      skills: result.skills || '',
      education: result.education || '',
      text: result.text || resumeText
    };
  } catch (error) {
    console.error('Resume Optimization Error:', error.message);
    throw new Error(`Failed to optimize resume: ${error.message}`);
  }
}

module.exports = {
  callLLM,
  analyzeJobDescription,
  analyzeResume,
  optimizeResume
};
