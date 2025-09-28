import * as fs from 'fs';
import * as path from 'path';
import { BrowserState } from '../browser/views';
import { ActionResult, AgentStepInfo } from './views';

// Message interfaces for LLM interaction
export interface SystemMessage {
  role: 'system';
  content: string;
}

export interface HumanMessage {
  role: 'user';
  content: string | Array<{
    type: 'text' | 'image_url';
    text?: string;
    image_url?: {
      url: string;
      detail?: string;
    };
  }>;
}

export interface AssistantMessage {
  role: 'assistant';
  content: string;
}

export type ChatMessage = SystemMessage | HumanMessage | AssistantMessage;

export class SystemPrompt {
  private defaultActionDescription: string;
  private maxActionsPerStep: number;
  private promptTemplate: string = '';
  public systemMessage: SystemMessage;

  constructor(
    actionDescription: string,
    maxActionsPerStep: number = 10,
    overrideSystemMessage?: string,
    extendSystemMessage?: string
  ) {
    this.defaultActionDescription = actionDescription;
    this.maxActionsPerStep = maxActionsPerStep;
    
    let prompt = '';
    
    if (overrideSystemMessage) {
      prompt = overrideSystemMessage;
    } else {
      this.loadPromptTemplate();
      prompt = this.promptTemplate.replace('{max_actions}', this.maxActionsPerStep.toString());
    }

    if (extendSystemMessage) {
      prompt += `\n${extendSystemMessage}`;
    }

    this.systemMessage = {
      role: 'system',
      content: prompt,
    };
  }

  private loadPromptTemplate(): void {
    try {
      // Try to load from the same directory as this TypeScript file
      const templatePath = path.join(__dirname, 'system_prompt.md');
      this.promptTemplate = fs.readFileSync(templatePath, 'utf-8');
    } catch (error) {
      // Fallback template if file doesn't exist
      console.warn('Could not load system_prompt.md, using fallback template');
      this.promptTemplate = this.getFallbackTemplate();
    }
  }

  private getFallbackTemplate(): string {
    return `
You are a browser automation agent that helps users complete tasks on web pages.

Your capabilities include:
- Navigating to URLs
- Clicking on elements
- Filling out forms
- Extracting information
- Taking screenshots
- Managing tabs

You can perform up to {max_actions} actions per step.

When interacting with web pages:
1. Always analyze the current state first
2. Plan your actions carefully
3. Use the available interactive elements
4. Provide clear feedback about what you're doing

You should respond with a JSON object containing your reasoning and the actions to take.
`;
  }

  getSystemMessage(): SystemMessage {
    return this.systemMessage;
  }
}

export class AgentMessagePrompt {
  private state: BrowserState;
  private result?: ActionResult[];
  private includeAttributes: string[];
  private stepInfo?: AgentStepInfo;

  constructor(
    state: BrowserState,
    result?: ActionResult[],
    includeAttributes: string[] = [],
    stepInfo?: AgentStepInfo
  ) {
    this.state = state;
    this.result = result;
    this.includeAttributes = includeAttributes;
    this.stepInfo = stepInfo;
  }

  getUserMessage(useVision: boolean = true): HumanMessage {
    let elementsText = '';
    
    // Get clickable elements text representation
    if (this.state.elementTree && typeof this.state.elementTree.clickableElementsToString === 'function') {
      elementsText = this.state.elementTree.clickableElementsToString(this.includeAttributes);
    }

    const hasContentAbove = (this.state.pixelsAbove || 0) > 0;
    const hasContentBelow = (this.state.pixelsBelow || 0) > 0;

    if (elementsText !== '') {
      if (hasContentAbove) {
        elementsText = `... ${this.state.pixelsAbove} pixels above - scroll or extract content to see more ...\n${elementsText}`;
      } else {
        elementsText = `[Start of page]\n${elementsText}`;
      }
      
      if (hasContentBelow) {
        elementsText = `${elementsText}\n... ${this.state.pixelsBelow} pixels below - scroll or extract content to see more ...`;
      } else {
        elementsText = `${elementsText}\n[End of page]`;
      }
    } else {
      elementsText = 'empty page';
    }

    let stepInfoDescription = '';
    if (this.stepInfo) {
      stepInfoDescription = `Current step: ${this.stepInfo.stepNumber + 1}/${this.stepInfo.maxSteps}`;
    }

    const now = new Date();
    const timeStr = now.toISOString().slice(0, 16).replace('T', ' ');
    stepInfoDescription += `Current date and time: ${timeStr}`;

    let stateDescription = `
[Task history memory ends]
[Current state starts here]
The following is one-time information - if you need to remember it write it to memory:
Current url: ${this.state.url}
Available tabs:
${JSON.stringify(this.state.tabs, null, 2)}
Interactive elements from top layer of the current page inside the viewport:
${elementsText}
${stepInfoDescription}
`;

    if (this.result) {
      for (let i = 0; i < this.result.length; i++) {
        const result = this.result[i];
        if (result.extractedContent) {
          stateDescription += `\nAction result ${i + 1}/${this.result.length}: ${result.extractedContent}`;
        }
        if (result.error) {
          // Only use last line of error
          const errorLines = result.error.split('\n');
          const error = errorLines[errorLines.length - 1];
          stateDescription += `\nAction error ${i + 1}/${this.result.length}: ...${error}`;
        }
      }
    }

    if (this.state.screenshot && useVision) {
      // Format message for vision model
      return {
        role: 'user',
        content: [
          { type: 'text', text: stateDescription },
          {
            type: 'image_url',
            image_url: { url: `data:image/png;base64,${this.state.screenshot}` },
          },
        ],
      };
    }

    return {
      role: 'user',
      content: stateDescription,
    };
  }
}

export class PlannerPrompt extends SystemPrompt {
  private availableActions: string;

  constructor(availableActions: string) {
    super(''); // Call parent with empty string since we override getSystemMessage
    this.availableActions = availableActions;
  }

  getSystemMessage(
    isPlannerReasoning: boolean = false,
    extendedPlannerSystemPrompt?: string
  ): SystemMessage | HumanMessage {
    let plannerPromptText = `
You are a planning agent that helps break down tasks into smaller steps and reason about the current state.
Your role is to:
1. Analyze the current state and history
2. Evaluate progress towards the ultimate goal
3. Identify potential challenges or roadblocks
4. Suggest the next high-level steps to take

Inside your messages, there will be AI messages from different agents with different formats.

Your output format should be always a JSON object with the following fields:
{
    "state_analysis": "Brief analysis of the current state and what has been done so far",
    "progress_evaluation": "Evaluation of progress towards the ultimate goal (as percentage and description)",
    "challenges": "List any potential challenges or roadblocks",
    "next_steps": "List 2-3 concrete next steps to take",
    "reasoning": "Explain your reasoning for the suggested next steps"
}

Ignore the other AI messages output structures.

Keep your responses concise and focused on actionable insights.
`;

    if (extendedPlannerSystemPrompt) {
      plannerPromptText += `\n${extendedPlannerSystemPrompt}`;
    }

    if (isPlannerReasoning) {
      return {
        role: 'user',
        content: plannerPromptText,
      };
    } else {
      return {
        role: 'system',
        content: plannerPromptText,
      };
    }
  }
}

// Utility functions for message handling
export function createSystemMessage(content: string): SystemMessage {
  return {
    role: 'system',
    content,
  };
}

export function createHumanMessage(content: string): HumanMessage {
  return {
    role: 'user',
    content,
  };
}

export function createAssistantMessage(content: string): AssistantMessage {
  return {
    role: 'assistant',
    content,
  };
}

export function createVisionMessage(
  textContent: string,
  imageUrl: string,
  detail: string = 'auto'
): HumanMessage {
  return {
    role: 'user',
    content: [
      { type: 'text', text: textContent },
      {
        type: 'image_url',
        image_url: { url: imageUrl, detail },
      },
    ],
  };
}