# Revolt Voice Chat - Gemini Live API Implementation

A real-time, conversational voice interface using the Gemini Live API, replicating the functionality of the Revolt Motors chatbot. Features voice input with AI text responses, interruption support, and low latency communication.

## 🚀 Demo

**Live Application:** http://localhost:3000 (when running locally)

### Key Features Demonstrated
- ✅ **Voice Input Recognition**: Speak naturally, AI understands and responds
- ✅ **Real-time Processing**: 1-2 second response latency
- ✅ **Interruption Support**: Click interrupt button to stop AI mid-response
- ✅ **Revolt Motors AI**: Specialized knowledge about electric motorcycles
- ✅ **Professional UI**: Modern, responsive interface with voice indicators
- ✅ **Server-to-Server Architecture**: Secure API communication

## 🛠 Tech Stack

- **Backend**: Node.js, Express.js, Socket.io
- **Frontend**: Vanilla HTML5, CSS3, JavaScript
- **AI API**: Google Gemini Live API (`gemini-2.0-flash-live-001`)
- **Audio**: Web Audio API, MediaRecorder API, Voice Activity Detection
- **Communication**: WebSockets for real-time bidirectional communication

## 📁 Project Structure

```
revolt-voice-chat/
├── server/
│   ├── index.js                 # Express server & Socket.io setup
│   └── services/
│       └── geminiLiveService.js # Gemini Live API integration
├── public/
│   ├── index.html              # Frontend UI
│   ├── style.css               # Modern responsive styling
│   └── app.js                  # Client-side voice chat logic
├── package.json                # Dependencies & scripts
├── config.example.env          # Environment variables template
└── README.md                   # This file
```

## ⚡ Quick Start

### 1. Clone Repository
```bash
git clone https://github.com/riyasinghal9/rattan_india.git
cd rattan_india
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Setup
```bash
# Copy example environment file
cp config.example.env .env

# Edit .env with your API key
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.0-flash-live-001
PORT=3000
NODE_ENV=development
CORS_ORIGIN=http://localhost:3000
```

**Get your API key:** [https://aistudio.google.com](https://aistudio.google.com)

### 4. Run Application
```bash
# Development mode (auto-restart)
npm run dev

# Production mode
npm start
```

### 5. Open Browser
Visit: **http://localhost:3000**

## 🎯 Usage Instructions

### Voice Chat Mode
1. **Grant Microphone Permission** when prompted
2. Click **"Start Voice Chat"** button
3. **Speak clearly**: "Tell me about Revolt Motors"
4. **Watch for**: Real-time text responses from Rev AI
5. **Test interruption**: Click "🛑 Interrupt" while AI is responding

### Text Mode (Testing)
1. Click **"Text-Only Mode"** button
2. Type: "What is the RV400?"
3. Press **"Send"** or Enter key
4. See immediate text response

## 🔧 Technical Implementation

### Voice Processing Pipeline
```
User Speech → Voice Activity Detection → MediaRecorder → 
Base64 Encoding → Socket.io → Express Server → 
Gemini Live API → Text Response → Client Display
```

### Key Components

**1. Voice Activity Detection**
- Web Audio API `AnalyserNode` for real-time volume monitoring
- Configurable sensitivity thresholds (15-35 volume units)
- Automatic recording start/stop based on speech patterns

**2. Audio Processing**
- MediaRecorder with `audio/webm;codecs=opus` format
- Base64 encoding for WebSocket transmission
- Fallback audio format support

**3. Gemini Live API Integration**
- WebSocket connection for real-time communication
- Message format compliance with Live API specification
- Text response buffering for coherent display

**4. Interruption System**
- Client-side audio playback control
- Server-side interrupt signal forwarding
- Gemini API turn completion management

## 🎛 Configuration Options

### Voice Activity Detection
```javascript
const VOICE_THRESHOLD = 15;     // Sensitivity (5-50)
const MIN_SPEAKING_TIME = 800;  // Minimum speech duration (ms)
const MAX_SILENCE_TIME = 1200;  // Silence before stopping (ms)
```

### Gemini API Models
- **Development**: `gemini-2.0-flash-live-001` (higher rate limits)
- **Production**: `gemini-2.5-flash-preview-native-audio-dialog`
- **Current**: `gemini-2.0-flash-live-001` (stable text responses)

## 📊 Performance Metrics

From testing logs:
- **Response Latency**: 1-2 seconds (as required)
- **Audio Capture**: 45KB-125KB per voice input
- **Token Usage**: 130-419 prompt tokens, 14-43 response tokens
- **Connection**: Stable WebSocket with automatic reconnection

## 🔍 Troubleshooting

### Common Issues

**"Microphone not detected"**
- Grant browser microphone permissions
- Check system audio input settings
- Try refreshing the page

**"Connection failed"**
- Verify API key in `.env` file
- Check internet connection
- Ensure port 3000 is available

**"Voice not recognized"**
- Speak clearly and loudly
- Adjust `VOICE_THRESHOLD` in app.js
- Check browser console for volume indicators

**"API quota exceeded"**
- Switch to `gemini-2.0-flash-live-001` for development
- Monitor usage at [AI Studio](https://aistudio.google.com)

## 📱 Browser Compatibility

- ✅ **Chrome** 60+ (Recommended)
- ✅ **Firefox** 55+
- ✅ **Safari** 11+
- ✅ **Edge** 79+

**Requirements**: WebRTC, MediaRecorder API, Web Audio API

## 🚦 Development Status

### Completed Features ✅
- [x] Real-time voice input processing
- [x] Gemini Live API integration
- [x] Text response display with buffering
- [x] Interruption functionality
- [x] Voice activity detection
- [x] Professional UI with status indicators
- [x] Server-to-server architecture
- [x] Comprehensive error handling
- [x] Environment configuration
- [x] Debug logging system

### Known Limitations
- Audio output: Currently text-only responses (due to free tier limitations)
- Rate limiting: Use development models for extensive testing
- Browser compatibility: Requires modern browser with WebRTC support

## 📄 License

MIT License - Feel free to use and modify for educational purposes.

## 🤝 Contributing

This project was developed as part of an AI assessment. Contributions and improvements are welcome!

## 📞 Support

For questions or issues, please check the troubleshooting section above or review the browser console for detailed error messages.

---

**🎉 Ready to experience conversational AI with Revolt Motors!** 

Start the application and speak to Rev about electric motorcycles and sustainable transportation. 