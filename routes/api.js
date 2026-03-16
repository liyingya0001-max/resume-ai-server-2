/**
 * API Routes
 *
 * This file contains all the API endpoints for the resume optimization service.
 * All requests are proxied through the backend to protect the LLM API key.
 */

const express = require('express');
const multer = require('multer');
const path = require('path');
const router = express.Router();

// Import services
const parserService = require('../services/parserService');
const aiService = require('../services/aiService');
const generatorService = require('../services/generatorService');
const ocrService = require('../services/ocrService');
const fs = require('fs');

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

// File filter - only allow PDF and DOCX
const fileFilter = (req, file, cb) => {
  const allowedTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only PDF and DOCX are allowed.'), false);
  }
};

const upload = multer({
  storage: storage,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024 // 5MB default
  },
  fileFilter: fileFilter
});

// ============================================
// API ENDPOINTS
// ============================================

/**
 * POST /api/optimize
 * Main endpoint for resume optimization
 *
 * Expected form-data:
 * - resume: File (PDF or DOCX)
 * - jobDescription: String (the job description text)
 */
router.post('/optimize', upload.single('resume'), async (req, res) => {
  try {
    // Validate request
    if (!req.file) {
      return res.status(400).json({ error: 'No resume file uploaded' });
    }

    if (!req.body.jobDescription || req.body.jobDescription.trim().length === 0) {
      return res.status(400).json({ error: 'Job description is required' });
    }

    const jobDescription = req.body.jobDescription.trim();
    const resumeFile = req.file;
    // Get user-provided API key (optional - will use server-side key if not provided)
    const userApiKey = req.body.apiKey ? req.body.apiKey.trim() : null;

    console.log('========================================');
    console.log('Processing resume optimization...');
    console.log('File:', resumeFile.originalname);
    console.log('JD length:', jobDescription.length, 'characters');
    console.log('API Key provided:', userApiKey ? 'Yes' : 'No (using server key)');
    console.log('========================================');

    // Step 1: Parse the resume
    console.log('Step 1: Parsing resume...');
    const resumeText = await parserService.parseResume(resumeFile.path, resumeFile.mimetype);
    console.log('Resume parsed successfully, length:', resumeText.length, 'characters');

    // Step 2: Analyze the job description
    console.log('Step 2: Analyzing job description...');
    const jdAnalysis = await aiService.analyzeJobDescription(jobDescription, userApiKey);
    console.log('JD analyzed, role:', jdAnalysis.role);

    // Step 3: Analyze the resume and calculate match score
    console.log('Step 3: Analyzing resume and calculating match score...');
    const resumeAnalysis = await aiService.analyzeResume(resumeText, jdAnalysis, userApiKey);
    console.log('Resume analyzed, match score:', resumeAnalysis.matchScore);

    // Step 4: Rewrite the resume
    console.log('Step 4: Rewriting resume...');
    const optimizedResume = await aiService.optimizeResume(resumeText, jdAnalysis, resumeAnalysis, userApiKey);
    console.log('Resume optimized successfully');

    // Step 5: Generate Word document
    console.log('Step 5: Generating Word document...');
    const docBuffer = await generatorService.generateWordDocument(optimizedResume);

    console.log('========================================');
    console.log('Optimization complete!');
    console.log('========================================');

    // Send response
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=optimized_resume.json');
    res.json({
      success: true,
      originalFileName: resumeFile.originalname,
      analysis: {
        matchScore: resumeAnalysis.matchScore,
        strengths: resumeAnalysis.strengths,
        gaps: resumeAnalysis.gaps,
        suggestions: resumeAnalysis.suggestions
      },
      jdAnalysis: {
        role: jdAnalysis.role,
        skills: jdAnalysis.skills,
        keywords: jdAnalysis.keywords,
        experienceLevel: jdAnalysis.experienceLevel
      },
      optimizedResume: optimizedResume,
      downloadWord: true,
      docBuffer: docBuffer.toString('base64')
    });

  } catch (error) {
    console.error('Error in /optimize:', error.message);
    res.status(500).json({
      error: error.message || 'Failed to optimize resume'
    });
  }
});

/**
 * POST /api/ocr
 * OCR endpoint for extracting text from images
 *
 * Expected form-data:
 * - image: File (PNG, JPG, JPEG, etc.)
 */
const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB max for images
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid image type. Only PNG, JPG, and WEBP are allowed.'), false);
    }
  }
});

router.post('/ocr', uploadImage.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file uploaded' });
    }

    console.log('========================================');
    console.log('Processing OCR for image...');
    console.log('File:', req.file.originalname);
    console.log('Size:', req.file.size, 'bytes');
    console.log('Type:', req.file.mimetype);
    console.log('========================================');

    // Extract text from image using OCR service
    const extractedText = await ocrService.extractTextFromImage(req.file.buffer, req.file.mimetype);

    console.log('OCR complete, extracted', extractedText.length, 'characters');

    res.json({
      success: true,
      text: extractedText,
      originalFileName: req.file.originalname
    });

  } catch (error) {
    console.error('Error in /ocr:', error.message);
    res.status(500).json({
      error: error.message || 'Failed to process image'
    });
  }
});

/**
 * POST /api/download
 * Download the optimized resume as Word document
 */
router.post('/download', async (req, res) => {
  try {
    const { resumeText, fileName } = req.body;

    if (!resumeText) {
      return res.status(400).json({ error: 'Resume text is required' });
    }

    // Generate Word document
    const docBuffer = await generatorService.generateWordDocument({ text: resumeText });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename=${fileName || 'optimized_resume.docx'}`);

    res.send(docBuffer);

  } catch (error) {
    console.error('Error in /download:', error.message);
    res.status(500).json({ error: 'Failed to generate document' });
  }
});

module.exports = router;
