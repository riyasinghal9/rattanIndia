const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const GeminiLiveService = require('./services/geminiLiveService');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN || "http://localhost:3000"
}));
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Serve the main HTML file
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  
  let geminiService = null;

  // Initialize Gemini Live session
  socket.on('start-session', async (data) => {
    try {
      console.log('Starting Gemini Live session for:', socket.id);
      
      geminiService = new GeminiLiveService();
      
      // Set up Gemini service event handlers
      geminiService.on('audio-response', (audioData) => {
        socket.emit('audio-response', audioData);
      });
      
      geminiService.on('text-response', (text) => {
        socket.emit('text-response', text);
      });
      
      geminiService.on('session-ended', () => {
        socket.emit('session-ended');
      });
      
      geminiService.on('error', (error) => {
        console.error('Gemini service error:', error);
        socket.emit('error', { message: error.message });
      });
      
      await geminiService.startSession();
      socket.emit('session-started');
      
    } catch (error) {
      console.error('Error starting session:', error);
      socket.emit('error', { message: 'Failed to start session' });
    }
  });

  // Handle audio input from client
  socket.on('audio-input', async (audioData) => {
    console.log('🎤 AUDIO INPUT RECEIVED - Type:', typeof audioData);
    console.log('🎤 Audio data keys:', Object.keys(audioData || {}));
    console.log('🎤 Audio length:', audioData?.audio?.length || 'NO AUDIO');
    console.log('🎤 MIME type:', audioData?.mimeType || 'NO MIME TYPE');
    
    try {
      if (geminiService && geminiService.isSessionActive()) {
        console.log('📤 FORWARDING TO GEMINI SERVICE...');
        await geminiService.sendAudio(audioData);
        console.log('✅ AUDIO FORWARDED TO GEMINI');
      } else {
        console.error('❌ GEMINI SERVICE NOT ACTIVE:', { 
          hasService: !!geminiService, 
          isActive: geminiService?.isSessionActive() 
        });
      }
    } catch (error) {
      console.error('❌ ERROR PROCESSING AUDIO:', error);
      socket.emit('error', { message: 'Failed to process audio input' });
    }
  });

  // Handle text input from client
  socket.on('text-input', async (text) => {
    try {
      if (geminiService && geminiService.isSessionActive()) {
        await geminiService.sendText(text);
      }
    } catch (error) {
      console.error('Error processing text input:', error);
      socket.emit('error', { message: 'Failed to process text input' });
    }
  });

  // Handle interruption
  socket.on('interrupt', async () => {
    try {
      if (geminiService && geminiService.isSessionActive()) {
        await geminiService.interrupt();
      }
    } catch (error) {
      console.error('Error handling interruption:', error);
    }
  });

  // End session
  socket.on('end-session', async () => {
    try {
      if (geminiService) {
        await geminiService.endSession();
        geminiService = null;
      }
    } catch (error) {
      console.error('Error ending session:', error);
    }
  });

  // Handle disconnection
  socket.on('disconnect', async () => {
    console.log('Client disconnected:', socket.id);
    try {
      if (geminiService) {
        await geminiService.endSession();
        geminiService = null;
      }
    } catch (error) {
      console.error('Error cleaning up on disconnect:', error);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Open http://localhost:${PORT} to view the application`);
}); 