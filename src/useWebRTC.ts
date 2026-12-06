import { useEffect, useState, useRef, useCallback } from "react";
import { io, Socket } from "socket.io-client";

export function useWebRTC(roomId: string, facingMode: "user" | "environment" = "user") {
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [connected, setConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<string>("Disconnected");
  const [currentFacingMode, setCurrentFacingMode] = useState<"user" | "environment">(facingMode);

  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const targetPeerIdRef = useRef<string | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  localStreamRef.current = localStream;

  const makingOfferRef = useRef<boolean>(false);
  const iceCandidatesQueueRef = useRef<RTCIceCandidateInit[]>([]);

  const flushIceCandidates = useCallback((pc: RTCPeerConnection) => {
    if (pc.remoteDescription && pc.remoteDescription.type && iceCandidatesQueueRef.current.length > 0) {
      console.log(`Flushing ${iceCandidatesQueueRef.current.length} queued ICE candidates`);
      const candidates = [...iceCandidatesQueueRef.current];
      iceCandidatesQueueRef.current = [];
      candidates.forEach((candidate) => {
        pc.addIceCandidate(new RTCIceCandidate(candidate)).catch((err) =>
          console.error("Error adding queued ICE candidate:", err)
        );
      });
    }
  }, []);

  const createPeerConnection = useCallback(() => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun2.l.google.com:19302" },
        { urls: "stun:stun3.l.google.com:19302" },
        { urls: "stun:stun4.l.google.com:19302" },
        { urls: "stun:global.stun.twilio.com:3478" },
      ],
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && targetPeerIdRef.current && socketRef.current) {
        socketRef.current.emit("ice-candidate", {
          target: targetPeerIdRef.current,
          candidate: event.candidate,
        });
      }
    };

    pc.ontrack = (event) => {
      console.log("Received remote stream/track:", event.streams[0]);
      if (event.streams && event.streams[0]) {
        setRemoteStream(event.streams[0]);
        setConnected(true);
        setConnectionStatus("Connected");
      }
    };

    pc.onconnectionstatechange = () => {
      console.log("WebRTC connection state:", pc.connectionState);
      setConnectionStatus(pc.connectionState);
      if (pc.connectionState === "connected") {
        setConnected(true);
      } else if (
        pc.connectionState === "disconnected" ||
        pc.connectionState === "failed" ||
        pc.connectionState === "closed"
      ) {
        setConnected(false);
      }
    };

    // Attach existing local tracks if available
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });
    }

    return pc;
  }, []);

  const startSending = async (preferredFacingMode?: "user" | "environment") => {
    const targetFacing = preferredFacingMode || currentFacingMode;
    try {
      setConnectionStatus("Requesting camera access...");
      
      // Stop old tracks if switching camera
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: 1280, max: 1920 },
            height: { ideal: 720, max: 1080 },
          },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      setLocalStream(stream);
      localStreamRef.current = stream;
      setCurrentFacingMode(targetFacing);

      const pc = peerConnectionRef.current;
      if (pc) {
        // Replace or add senders
        const senders = pc.getSenders();
        const videoTrack = stream.getVideoTracks()[0];
        
        if (videoTrack) {
          const sender = senders.find((s) => s.track && s.track.kind === "video");
          if (sender) {
            await sender.replaceTrack(videoTrack);
          } else {
            pc.addTrack(videoTrack, stream);
          }
        }

        // Send offer if peer connected and signalingState is stable
        if (targetPeerIdRef.current && socketRef.current) {
          if (pc.signalingState === "stable") {
            makingOfferRef.current = true;
            try {
              const offer = await pc.createOffer({ offerToReceiveVideo: true });
              await pc.setLocalDescription(offer);
              socketRef.current.emit("offer", {
                target: targetPeerIdRef.current,
                caller: socketRef.current.id,
                sdp: pc.localDescription || offer,
              });
            } catch (err) {
              console.error("Error creating offer in startSending:", err);
            } finally {
              makingOfferRef.current = false;
            }
          }
        }
      }
      return stream;
    } catch (err) {
      console.error("Error starting camera in WebRTC:", err);
      setConnectionStatus("Camera access denied or unavailable");
      return null;
    }
  };

  const toggleCamera = async () => {
    const nextMode = currentFacingMode === "user" ? "environment" : "user";
    return await startSending(nextMode);
  };

  useEffect(() => {
    if (!roomId) return;

    setConnectionStatus("Connecting socket...");
    const socket = io();
    socketRef.current = socket;

    const pc = createPeerConnection();
    peerConnectionRef.current = pc;

    socket.on("connect", () => {
      console.log("Socket connected, joining room:", roomId);
      setConnectionStatus("Joined room, waiting for peer...");
      socket.emit("join-room", roomId);
    });

    socket.on("user-connected", async (userId) => {
      console.log("Peer connected:", userId);
      targetPeerIdRef.current = userId;
      setConnectionStatus("Peer found, establishing connection...");

      try {
        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((track) => {
            const senders = pc.getSenders();
            const exists = senders.some((s) => s.track === track);
            if (!exists) {
              pc.addTrack(track, localStreamRef.current!);
            }
          });
        }

        if (pc.signalingState !== "stable") {
          console.log("Signaling state is not stable during user-connected, rolling back local description");
          await pc.setLocalDescription({ type: "rollback" }).catch(() => {});
        }

        makingOfferRef.current = true;
        const offer = await pc.createOffer({
          offerToReceiveVideo: true,
          offerToReceiveAudio: false,
        });
        await pc.setLocalDescription(offer);
        socket.emit("offer", {
          target: userId,
          caller: socket.id,
          sdp: pc.localDescription || offer,
        });
      } catch (err) {
        console.error("Error sending offer:", err);
      } finally {
        makingOfferRef.current = false;
      }
    });

    socket.on("offer", async (payload) => {
      console.log("Received offer from:", payload.caller, "in state:", pc.signalingState);
      targetPeerIdRef.current = payload.caller;
      setConnectionStatus("Connecting to peer video...");

      try {
        const isPolite = socket.id ? socket.id.localeCompare(payload.caller) > 0 : true;
        const offerCollision = makingOfferRef.current || pc.signalingState !== "stable";

        if (offerCollision) {
          if (!isPolite) {
            console.log("Offer collision detected; impolite peer ignores incoming offer");
            return;
          }
          console.log("Offer collision detected; polite peer rolling back local offer");
          try {
            await pc.setLocalDescription({ type: "rollback" });
          } catch (rollbackErr) {
            console.warn("Rollback failed or ignored:", rollbackErr);
          }
        }

        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));

        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((track) => {
            const senders = pc.getSenders();
            const exists = senders.some((s) => s.track === track);
            if (!exists) {
              pc.addTrack(track, localStreamRef.current!);
            }
          });
        }

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("answer", {
          target: payload.caller,
          caller: socket.id,
          sdp: pc.localDescription || answer,
        });
        flushIceCandidates(pc);
      } catch (err) {
        console.error("Error processing offer:", err);
      }
    });

    socket.on("answer", async (payload) => {
      console.log("Received answer from:", payload.caller, "in state:", pc.signalingState);
      try {
        if (pc.signalingState === "have-local-offer") {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
          flushIceCandidates(pc);
        } else {
          console.warn(`Ignoring answer received in '${pc.signalingState}' state`);
        }
      } catch (err) {
        console.error("Error setting remote description from answer:", err);
      }
    });

    socket.on("user-disconnected", (userId) => {
      console.log("Peer disconnected:", userId);
      if (targetPeerIdRef.current === userId) {
        setConnected(false);
        setRemoteStream(null);
        setConnectionStatus("Peer disconnected, awaiting reconnect...");
        targetPeerIdRef.current = null;
      }
    });

    socket.on("ice-candidate", async (payload) => {
      try {
        if (payload.candidate) {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
          } else {
            iceCandidatesQueueRef.current.push(payload.candidate);
          }
        }
      } catch (err) {
        console.error("Error adding ICE candidate:", err);
      }
    });

    return () => {
      console.log("Cleaning up WebRTC & socket...");
      socket.disconnect();
      pc.close();
      peerConnectionRef.current = null;
      socketRef.current = null;
      targetPeerIdRef.current = null;
    };
  }, [roomId, createPeerConnection]);

  return {
    localStream,
    remoteStream,
    connected,
    connectionStatus,
    currentFacingMode,
    startSending,
    toggleCamera,
  };
}
