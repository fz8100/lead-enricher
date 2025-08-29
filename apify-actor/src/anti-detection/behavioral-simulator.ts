/**
 * Advanced Behavioral Pattern Simulation System
 * Mimics human-like interactions to avoid bot detection
 */

import { Log } from '@apify/log';

const log = new Log();

export interface MouseMovement {
  x: number;
  y: number;
  timestamp: number;
  velocity: number;
  acceleration: number;
}

export interface TypingPattern {
  char: string;
  keyDownTime: number;
  keyUpTime: number;
  dwellTime: number; // Time between key down and key up
  flightTime: number; // Time between key up and next key down
}

export interface ScrollBehavior {
  direction: 'up' | 'down';
  distance: number;
  duration: number;
  easing: 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';
  pauses: number[];
}

export interface HumanBehaviorProfile {
  id: string;
  mouseMovements: MouseMovement[];
  typingPatterns: TypingPattern[];
  scrollBehaviors: ScrollBehavior[];
  pageInteractionTiming: {
    initialDelay: number; // Time before first interaction
    betweenInteractions: number[]; // Array of delays between interactions
    focusGainDelay: number; // Time after gaining focus
    readingPauses: number[]; // Natural reading pauses
  };
  attentionSpan: {
    averagePageTime: number; // Average time spent on page
    variability: number; // Percentage variation
    quickExitProbability: number; // Chance of quick exit
    deepEngagementProbability: number; // Chance of extended engagement
  };
  clickPatterns: {
    accuracy: number; // Percentage accuracy (100% = always perfect center)
    doubleClickProbability: number; // Chance of accidental double clicks
    rightClickProbability: number; // Chance of right clicks
    hoverBeforeClick: boolean; // Whether to hover before clicking
    hoverDuration: number; // How long to hover
  };
}

export interface BehaviorSession {
  id: string;
  profile: HumanBehaviorProfile;
  platform: 'google' | 'yelp' | 'general';
  startTime: Date;
  lastActivity: Date;
  interactionCount: number;
  currentState:
    | 'idle'
    | 'reading'
    | 'scrolling'
    | 'clicking'
    | 'typing'
    | 'navigating';
  fatigue: number; // 0-1, affects timing and accuracy
  sessionDuration: number;
}

export class BehavioralSimulator {
  private sessions: Map<string, BehaviorSession> = new Map();
  private behaviorProfiles: HumanBehaviorProfile[] = [];
  private readonly maxSessionDuration: number = 2 * 60 * 60 * 1000; // 2 hours
  private readonly fatigueRate: number = 0.0001; // Per interaction

  constructor() {
    this.initializeBehaviorProfiles();
    this.startSessionCleanup();

    log.info('BehavioralSimulator: Initialized with human behavior patterns');
  }

  /**
   * Initialize realistic behavior profiles
   */
  private initializeBehaviorProfiles(): void {
    this.behaviorProfiles = [
      this.createFocusedUserProfile(),
      this.createCasualUserProfile(),
      this.createExperiencedUserProfile(),
      this.createHurriedUserProfile(),
      this.createDetailOrientedUserProfile(),
    ];

    log.debug('BehavioralSimulator: Created behavior profiles', {
      profileCount: this.behaviorProfiles.length,
    });
  }

  /**
   * Create focused user behavior profile
   */
  private createFocusedUserProfile(): HumanBehaviorProfile {
    return {
      id: 'focused_user',
      mouseMovements: this.generateMouseMovements('smooth'),
      typingPatterns: this.generateTypingPatterns('steady'),
      scrollBehaviors: this.generateScrollBehaviors('controlled'),
      pageInteractionTiming: {
        initialDelay: 800 + Math.random() * 1200, // 0.8-2s
        betweenInteractions: [200, 300, 150, 400, 250], // Consistent timing
        focusGainDelay: 150 + Math.random() * 100, // Quick focus
        readingPauses: [1200, 1800, 900, 1500], // Moderate reading time
      },
      attentionSpan: {
        averagePageTime: 25000, // 25 seconds
        variability: 0.3, // ±30%
        quickExitProbability: 0.1, // Low bounce rate
        deepEngagementProbability: 0.4, // High engagement
      },
      clickPatterns: {
        accuracy: 0.95, // Very accurate
        doubleClickProbability: 0.02, // Rare mistakes
        rightClickProbability: 0.05, // Occasional right clicks
        hoverBeforeClick: true,
        hoverDuration: 200 + Math.random() * 150,
      },
    };
  }

  /**
   * Create casual user behavior profile
   */
  private createCasualUserProfile(): HumanBehaviorProfile {
    return {
      id: 'casual_user',
      mouseMovements: this.generateMouseMovements('natural'),
      typingPatterns: this.generateTypingPatterns('variable'),
      scrollBehaviors: this.generateScrollBehaviors('natural'),
      pageInteractionTiming: {
        initialDelay: 1500 + Math.random() * 2000, // 1.5-3.5s
        betweenInteractions: [400, 600, 300, 800, 1200], // More variable
        focusGainDelay: 300 + Math.random() * 200,
        readingPauses: [2000, 3000, 1500, 2500, 4000], // Longer reading
      },
      attentionSpan: {
        averagePageTime: 35000, // 35 seconds
        variability: 0.5, // ±50%
        quickExitProbability: 0.2,
        deepEngagementProbability: 0.3,
      },
      clickPatterns: {
        accuracy: 0.85, // Good accuracy
        doubleClickProbability: 0.08, // Some mistakes
        rightClickProbability: 0.12, // More exploration
        hoverBeforeClick: Math.random() > 0.3, // Sometimes hover
        hoverDuration: 300 + Math.random() * 200,
      },
    };
  }

  /**
   * Create experienced user behavior profile
   */
  private createExperiencedUserProfile(): HumanBehaviorProfile {
    return {
      id: 'experienced_user',
      mouseMovements: this.generateMouseMovements('efficient'),
      typingPatterns: this.generateTypingPatterns('fast'),
      scrollBehaviors: this.generateScrollBehaviors('quick'),
      pageInteractionTiming: {
        initialDelay: 400 + Math.random() * 600, // Quick start
        betweenInteractions: [150, 200, 100, 250, 180], // Fast interactions
        focusGainDelay: 50 + Math.random() * 50,
        readingPauses: [800, 1200, 600, 1000], // Quick reading
      },
      attentionSpan: {
        averagePageTime: 18000, // 18 seconds
        variability: 0.2, // ±20%
        quickExitProbability: 0.3, // Higher bounce
        deepEngagementProbability: 0.2, // Lower engagement
      },
      clickPatterns: {
        accuracy: 0.98, // Very accurate
        doubleClickProbability: 0.01, // Rare mistakes
        rightClickProbability: 0.15, // Shortcuts usage
        hoverBeforeClick: false, // Direct clicking
        hoverDuration: 50 + Math.random() * 50,
      },
    };
  }

  /**
   * Create hurried user behavior profile
   */
  private createHurriedUserProfile(): HumanBehaviorProfile {
    return {
      id: 'hurried_user',
      mouseMovements: this.generateMouseMovements('jerky'),
      typingPatterns: this.generateTypingPatterns('rushed'),
      scrollBehaviors: this.generateScrollBehaviors('fast'),
      pageInteractionTiming: {
        initialDelay: 200 + Math.random() * 400, // Very quick
        betweenInteractions: [100, 80, 150, 120, 90], // Fast but inconsistent
        focusGainDelay: 30 + Math.random() * 70,
        readingPauses: [500, 800, 400, 600], // Quick scanning
      },
      attentionSpan: {
        averagePageTime: 12000, // 12 seconds
        variability: 0.4, // ±40%
        quickExitProbability: 0.4, // High bounce
        deepEngagementProbability: 0.1, // Low engagement
      },
      clickPatterns: {
        accuracy: 0.75, // Less accurate due to speed
        doubleClickProbability: 0.12, // More mistakes
        rightClickProbability: 0.08, // Less exploration
        hoverBeforeClick: false,
        hoverDuration: 20 + Math.random() * 30,
      },
    };
  }

  /**
   * Create detail-oriented user behavior profile
   */
  private createDetailOrientedUserProfile(): HumanBehaviorProfile {
    return {
      id: 'detail_oriented_user',
      mouseMovements: this.generateMouseMovements('precise'),
      typingPatterns: this.generateTypingPatterns('careful'),
      scrollBehaviors: this.generateScrollBehaviors('methodical'),
      pageInteractionTiming: {
        initialDelay: 2000 + Math.random() * 2000, // Deliberate start
        betweenInteractions: [600, 800, 500, 1000, 750], // Thoughtful timing
        focusGainDelay: 400 + Math.random() * 200,
        readingPauses: [3000, 4500, 2500, 3500, 5000], // Extended reading
      },
      attentionSpan: {
        averagePageTime: 45000, // 45 seconds
        variability: 0.25, // ±25%
        quickExitProbability: 0.05, // Very low bounce
        deepEngagementProbability: 0.6, // High engagement
      },
      clickPatterns: {
        accuracy: 0.99, // Extremely accurate
        doubleClickProbability: 0.005, // Almost no mistakes
        rightClickProbability: 0.25, // High exploration
        hoverBeforeClick: true,
        hoverDuration: 500 + Math.random() * 300,
      },
    };
  }

  /**
   * Generate mouse movements based on style
   */
  private generateMouseMovements(
    style: 'smooth' | 'natural' | 'efficient' | 'jerky' | 'precise'
  ): MouseMovement[] {
    const movements: MouseMovement[] = [];
    const baseCount = style === 'efficient' ? 8 : style === 'jerky' ? 15 : 12;
    const count = baseCount + Math.floor(Math.random() * 6);

    let currentX = Math.random() * 1920;
    let currentY = Math.random() * 1080;
    let timestamp = 0;

    for (let i = 0; i < count; i++) {
      const targetX = Math.random() * 1920;
      const targetY = Math.random() * 1080;
      const distance = Math.sqrt(
        Math.pow(targetX - currentX, 2) + Math.pow(targetY - currentY, 2)
      );

      // Generate movement based on style
      let velocity: number;
      let acceleration: number;
      let timeDelta: number;

      switch (style) {
        case 'smooth':
          velocity = 200 + Math.random() * 100; // 200-300px/s
          acceleration = 0.1 + Math.random() * 0.1;
          timeDelta = (distance / velocity) * 1000; // Convert to ms
          break;
        case 'efficient':
          velocity = 400 + Math.random() * 200; // Fast movements
          acceleration = 0.2 + Math.random() * 0.1;
          timeDelta = (distance / velocity) * 1000;
          break;
        case 'jerky':
          velocity = 150 + Math.random() * 300; // Variable speed
          acceleration = 0.3 + Math.random() * 0.3; // High variation
          timeDelta = (distance / velocity) * 1000;
          break;
        case 'precise':
          velocity = 180 + Math.random() * 80; // Consistent speed
          acceleration = 0.05 + Math.random() * 0.05; // Low variation
          timeDelta = (distance / velocity) * 1000;
          break;
        default: // natural
          velocity = 250 + Math.random() * 150;
          acceleration = 0.15 + Math.random() * 0.2;
          timeDelta = (distance / velocity) * 1000;
      }

      timestamp += timeDelta;

      movements.push({
        x: targetX,
        y: targetY,
        timestamp,
        velocity,
        acceleration,
      });

      currentX = targetX;
      currentY = targetY;
    }

    return movements;
  }

  /**
   * Generate typing patterns based on style
   */
  private generateTypingPatterns(
    style: 'steady' | 'variable' | 'fast' | 'rushed' | 'careful'
  ): TypingPattern[] {
    const patterns: TypingPattern[] = [];
    const sampleText = 'business search query example';

    let timestamp = 0;

    for (const char of sampleText) {
      let dwellTime: number; // Key press duration
      let flightTime: number; // Time to next key

      switch (style) {
        case 'steady':
          dwellTime = 80 + Math.random() * 20; // 80-100ms
          flightTime = 120 + Math.random() * 40; // 120-160ms
          break;
        case 'fast':
          dwellTime = 60 + Math.random() * 15; // 60-75ms
          flightTime = 80 + Math.random() * 30; // 80-110ms
          break;
        case 'rushed':
          dwellTime = 70 + Math.random() * 30; // Variable
          flightTime = 60 + Math.random() * 60; // Very variable
          break;
        case 'careful':
          dwellTime = 100 + Math.random() * 30; // 100-130ms
          flightTime = 200 + Math.random() * 100; // 200-300ms
          break;
        default: // variable
          dwellTime = 70 + Math.random() * 40; // 70-110ms
          flightTime = 100 + Math.random() * 80; // 100-180ms
      }

      patterns.push({
        char,
        keyDownTime: timestamp,
        keyUpTime: timestamp + dwellTime,
        dwellTime,
        flightTime,
      });

      timestamp += dwellTime + flightTime;
    }

    return patterns;
  }

  /**
   * Generate scroll behaviors based on style
   */
  private generateScrollBehaviors(
    style: 'controlled' | 'natural' | 'quick' | 'fast' | 'methodical'
  ): ScrollBehavior[] {
    const behaviors: ScrollBehavior[] = [];
    const scrollCount = style === 'quick' ? 3 : style === 'methodical' ? 8 : 5;

    for (let i = 0; i < scrollCount; i++) {
      const direction: 'up' | 'down' = Math.random() > 0.8 ? 'up' : 'down';
      let distance: number;
      let duration: number;
      let pauses: number[];
      let easing: 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';

      switch (style) {
        case 'controlled':
          distance = 200 + Math.random() * 300; // 200-500px
          duration = 800 + Math.random() * 400; // 0.8-1.2s
          pauses = [100, 150, 200].slice(0, Math.floor(Math.random() * 3));
          easing = 'ease-in-out';
          break;
        case 'quick':
          distance = 400 + Math.random() * 400; // 400-800px
          duration = 300 + Math.random() * 200; // 0.3-0.5s
          pauses = []; // No pauses
          easing = 'ease-out';
          break;
        case 'fast':
          distance = 600 + Math.random() * 600; // 600-1200px
          duration = 200 + Math.random() * 100; // 0.2-0.3s
          pauses = [];
          easing = 'linear';
          break;
        case 'methodical':
          distance = 150 + Math.random() * 200; // 150-350px
          duration = 1000 + Math.random() * 500; // 1-1.5s
          pauses = [200, 300, 400, 150].slice(
            0,
            Math.floor(Math.random() * 4) + 1
          );
          easing = 'ease-in-out';
          break;
        default: // natural
          distance = 300 + Math.random() * 400; // 300-700px
          duration = 600 + Math.random() * 400; // 0.6-1s
          pauses = [100, 200].slice(0, Math.floor(Math.random() * 2));
          easing = 'ease-out';
      }

      behaviors.push({
        direction,
        distance,
        duration,
        easing,
        pauses,
      });
    }

    return behaviors;
  }

  /**
   * Start a new behavior session
   */
  public startSession(
    platform: 'google' | 'yelp' | 'general',
    proxyHash: string
  ): BehaviorSession {
    const sessionId = `${platform}_${proxyHash}_${Date.now()}`;

    // Select a random behavior profile
    const profile =
      this.behaviorProfiles[
        Math.floor(Math.random() * this.behaviorProfiles.length)
      ];

    const session: BehaviorSession = {
      id: sessionId,
      profile,
      platform,
      startTime: new Date(),
      lastActivity: new Date(),
      interactionCount: 0,
      currentState: 'idle',
      fatigue: 0,
      sessionDuration: 0,
    };

    this.sessions.set(sessionId, session);

    log.debug('BehavioralSimulator: Started new behavior session', {
      sessionId,
      platform,
      profileId: profile.id,
    });

    return session;
  }

  /**
   * Get behavior delays for page interaction
   */
  public async getPageInteractionDelays(sessionId: string): Promise<{
    initialDelay: number;
    readingPause: number;
    betweenInteractions: number;
  }> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    const profile = session.profile;
    const fatigueFactor = 1 + session.fatigue * 0.5; // Up to 50% slower when fatigued

    // Apply fatigue to timing
    const initialDelay =
      profile.pageInteractionTiming.initialDelay * fatigueFactor;
    const readingPause =
      profile.pageInteractionTiming.readingPauses[
        Math.floor(
          Math.random() * profile.pageInteractionTiming.readingPauses.length
        )
      ] * fatigueFactor;
    const betweenInteractions =
      profile.pageInteractionTiming.betweenInteractions[
        Math.floor(
          Math.random() *
            profile.pageInteractionTiming.betweenInteractions.length
        )
      ] * fatigueFactor;

    // Update session state
    session.lastActivity = new Date();
    session.interactionCount++;
    session.fatigue += this.fatigueRate;
    session.currentState = 'reading';

    log.debug('BehavioralSimulator: Generated interaction delays', {
      sessionId,
      initialDelay: Math.round(initialDelay),
      readingPause: Math.round(readingPause),
      betweenInteractions: Math.round(betweenInteractions),
      fatigue: session.fatigue.toFixed(4),
    });

    return {
      initialDelay: Math.round(initialDelay),
      readingPause: Math.round(readingPause),
      betweenInteractions: Math.round(betweenInteractions),
    };
  }

  /**
   * Simulate mouse movement to element
   */
  public async simulateMouseMovement(
    sessionId: string,
    targetElement: { x: number; y: number }
  ): Promise<MouseMovement[]> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    const profile = session.profile;
    const movements = [...profile.mouseMovements];

    // Generate movement to target with some human error
    const accuracy = profile.clickPatterns.accuracy;
    const errorX = (1 - accuracy) * 20 * (Math.random() - 0.5); // ±10px error at 50% accuracy
    const errorY = (1 - accuracy) * 20 * (Math.random() - 0.5);

    const finalMovement: MouseMovement = {
      x: targetElement.x + errorX,
      y: targetElement.y + errorY,
      timestamp: movements[movements.length - 1]?.timestamp + 100 || 100,
      velocity: 200 + Math.random() * 100,
      acceleration: 0.1 + Math.random() * 0.1,
    };

    movements.push(finalMovement);

    session.currentState = 'clicking';
    session.lastActivity = new Date();

    return movements;
  }

  /**
   * Simulate typing behavior
   */
  public async simulateTyping(
    sessionId: string,
    text: string
  ): Promise<TypingPattern[]> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    const profile = session.profile;
    const patterns: TypingPattern[] = [];

    let timestamp = 0;
    const fatigueFactor = 1 + session.fatigue * 0.3;

    for (const char of text) {
      // Get base timing from profile
      const basePattern = profile.typingPatterns[0] || {
        dwellTime: 80,
        flightTime: 120,
      };

      const dwellTime =
        basePattern.dwellTime * fatigueFactor * (0.8 + Math.random() * 0.4);
      const flightTime =
        basePattern.flightTime * fatigueFactor * (0.8 + Math.random() * 0.4);

      patterns.push({
        char,
        keyDownTime: timestamp,
        keyUpTime: timestamp + dwellTime,
        dwellTime,
        flightTime,
      });

      timestamp += dwellTime + flightTime;
    }

    session.currentState = 'typing';
    session.lastActivity = new Date();
    session.interactionCount += text.length;

    return patterns;
  }

  /**
   * Simulate scroll behavior
   */
  public async simulateScrolling(sessionId: string): Promise<ScrollBehavior> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    const profile = session.profile;
    const scrollBehaviors = profile.scrollBehaviors;
    const selectedBehavior =
      scrollBehaviors[Math.floor(Math.random() * scrollBehaviors.length)];

    // Apply fatigue - tired users scroll less precisely
    const fatigueFactor = 1 + session.fatigue * 0.2;
    const behavior: ScrollBehavior = {
      ...selectedBehavior,
      duration: selectedBehavior.duration * fatigueFactor,
      pauses: selectedBehavior.pauses.map(p => p * fatigueFactor),
    };

    session.currentState = 'scrolling';
    session.lastActivity = new Date();
    session.interactionCount++;

    return behavior;
  }

  /**
   * Determine if user should exit page early
   */
  public shouldExitEarly(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return false;
    }

    const profile = session.profile;
    const sessionDuration = Date.now() - session.startTime.getTime();

    // Higher chance of early exit if fatigued or if it's in the user's profile
    const fatigueExitChance = session.fatigue * 0.3; // Up to 30% from fatigue
    const profileExitChance = profile.attentionSpan.quickExitProbability;
    const totalExitChance = Math.min(
      fatigueExitChance + profileExitChance,
      0.8
    );

    // Also consider if we've been on page too long relative to profile
    const expectedPageTime =
      profile.attentionSpan.averagePageTime *
      (1 + profile.attentionSpan.variability);

    if (sessionDuration > expectedPageTime * 1.5) {
      return Math.random() < 0.4; // 40% chance if way over expected time
    }

    return Math.random() < totalExitChance;
  }

  /**
   * Get session statistics
   */
  public getSessionStats(sessionId: string): {
    duration: number;
    interactions: number;
    fatigue: number;
    currentState: string;
    profileId: string;
    estimatedHumanLikeness: number;
  } | null {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return null;
    }

    const duration = Date.now() - session.startTime.getTime();

    // Calculate human-likeness score based on various factors
    const baseScore = 0.8; // Start with 80%
    const fatigueBonus = Math.min(session.fatigue * 100, 0.1); // Up to 10% for fatigue
    const interactionBonus = Math.min(session.interactionCount / 100, 0.05); // Up to 5% for interactions
    const durationPenalty = duration > this.maxSessionDuration ? -0.2 : 0; // -20% if too long

    const estimatedHumanLikeness = Math.max(
      0.1,
      Math.min(
        1.0,
        baseScore + fatigueBonus + interactionBonus + durationPenalty
      )
    );

    return {
      duration,
      interactions: session.interactionCount,
      fatigue: session.fatigue,
      currentState: session.currentState,
      profileId: session.profile.id,
      estimatedHumanLikeness,
    };
  }

  /**
   * Clean up expired sessions
   */
  private startSessionCleanup(): void {
    setInterval(
      () => {
        const now = Date.now();
        let cleanedCount = 0;

        for (const [sessionId, session] of this.sessions.entries()) {
          const sessionAge = now - session.startTime.getTime();
          const inactiveTime = now - session.lastActivity.getTime();

          // Clean up sessions that are too old or inactive
          if (
            sessionAge > this.maxSessionDuration ||
            inactiveTime > 30 * 60 * 1000
          ) {
            this.sessions.delete(sessionId);
            cleanedCount++;
          }
        }

        if (cleanedCount > 0) {
          log.debug('BehavioralSimulator: Cleaned up expired sessions', {
            cleanedSessions: cleanedCount,
            activeSessions: this.sessions.size,
          });
        }
      },
      10 * 60 * 1000
    ); // Clean up every 10 minutes
  }

  /**
   * Get overall statistics
   */
  public getOverallStats(): {
    activeSessions: number;
    profileDistribution: Record<string, number>;
    averageFatigue: number;
    averageSessionDuration: number;
    totalInteractions: number;
  } {
    const sessions = Array.from(this.sessions.values());
    const totalSessions = sessions.length;

    if (totalSessions === 0) {
      return {
        activeSessions: 0,
        profileDistribution: {},
        averageFatigue: 0,
        averageSessionDuration: 0,
        totalInteractions: 0,
      };
    }

    // Profile distribution
    const profileDistribution: Record<string, number> = {};
    let totalFatigue = 0;
    let totalDuration = 0;
    let totalInteractions = 0;

    sessions.forEach(session => {
      profileDistribution[session.profile.id] =
        (profileDistribution[session.profile.id] || 0) + 1;

      totalFatigue += session.fatigue;
      totalDuration += Date.now() - session.startTime.getTime();
      totalInteractions += session.interactionCount;
    });

    return {
      activeSessions: totalSessions,
      profileDistribution,
      averageFatigue: totalFatigue / totalSessions,
      averageSessionDuration: totalDuration / totalSessions,
      totalInteractions,
    };
  }

  /**
   * Force end session
   */
  public endSession(sessionId: string): void {
    this.sessions.delete(sessionId);
    log.debug('BehavioralSimulator: Ended session', { sessionId });
  }

  /**
   * Clean up all sessions
   */
  public destroy(): void {
    this.sessions.clear();
    log.info('BehavioralSimulator: Destroyed all sessions');
  }
}
