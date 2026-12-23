# ChatSpace

A real-time chat application built with the MERN stack, Socket.IO and Redis. It allows users to communicate through private and group conversations, share media and manage their profiles.

## Included features

### User accounts and profiles

- User registration and login with JWT authentication.
- Password hashing using bcrypt.
- Unique, case-insensitive usernames and user search by name, username or email.
- Change usernames and upload profile pictures.
- Default avatars using user initials.
- Redis-based login rate limiting.

### Messaging

- Private and group conversations.
- Real-time message sending and receiving.
- Message history stored in MongoDB with pagination.
- Edit sent messages and media captions.
- Image and video sharing with optional captions.
- Media previews, video playback and downloads.

### Real-time communication

- Socket.IO room management.
- Redis-based online/offline status and last-seen tracking.
- Typing indicators.
- Message delivery and read receipts.
- Automatic socket reconnection.
- Redis Adapter for communication between multiple server instances.

### Business rules

- Usernames must contain 3–24 letters, numbers or underscores.
- Duplicate private conversations and duplicate message submissions are prevented.
- Only conversation participants can access their messages and attachments.
- Only the sender can edit a message.
- Profile pictures are limited to 3 MB and resized to 256 × 256 pixels.
- Media attachments are limited to 10 MB. Supported formats are JPG, PNG, WebP, MP4 and WebM.

## Technology stack

- Frontend: React, Vite, HTML and CSS
- Backend: Node.js and Express.js
- Database: MongoDB and Mongoose
- Real-time communication: Socket.IO and Redis
- Media processing: Multer and Sharp

## Requirements

- Node.js 22.12 or later
- MongoDB connection string
- Redis 7 or later (local or Docker-based)
- npm
