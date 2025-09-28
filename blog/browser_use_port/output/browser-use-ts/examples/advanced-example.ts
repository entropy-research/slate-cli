/**
 * Advanced Browser-Use Example with Custom Functions
 * 
 * This example demonstrates advanced features including:
 * - Custom actions and functions
 * - Multiple LLM models for different tasks
 * - Error handling and recovery
 * - Step hooks and callbacks
 * - Custom output validation
 * 
 * Requirements:
 * - Set OPENAI_API_KEY in your environment variables
 * - Run: npm install browser-use-ts
 */

import { 
  Agent, 
  Controller, 
  Registry,
  BrowserConfig, 
  Browser,
  AgentStepInfo,
  ActionResult
} from '../src';
import { ChatOpenAI } from '@langchain/openai';
import * as dotenv from 'dotenv';
import * as fs from 'fs/promises';

// Load environment variables
dotenv.config();

// Initialize different models for different tasks
const mainLlm = new ChatOpenAI({
  modelName: 'gpt-4o',
  temperature: 0.0,
});

const extractionLlm = new ChatOpenAI({
  modelName: 'gpt-4o-mini', // Cheaper model for simple extraction
  temperature: 0.0,
});

const plannerLlm = new ChatOpenAI({
  modelName: 'gpt-4o',
  temperature: 0.2, // Slightly higher temperature for creative planning
});

// Custom action for taking notes
interface TakeNotesParams {
  notes: string;
  category?: string;
}

// Custom registry with additional actions
class CustomRegistry extends Registry {
  constructor() {
    super();
    
    // Register custom action for taking notes
    this.registerAction(
      'take_notes',
      'Take notes about important information found during browsing',
      {
        notes: 'string',
        category: 'string?'
      },
      async (params: TakeNotesParams) => {
        const timestamp = new Date().toISOString();
        const note = {
          timestamp,
          category: params.category || 'general',
          content: params.notes
        };
        
        console.log(`📝 Note taken [${note.category}]: ${note.content}`);
        
        // Save to file
        try {
          const existingNotes = await fs.readFile('./browsing-notes.json', 'utf8')
            .then(data => JSON.parse(data))
            .catch(() => []);
          
          existingNotes.push(note);
          await fs.writeFile('./browsing-notes.json', JSON.stringify(existingNotes, null, 2));
          
          return {
            isDone: false,
            extractedContent: `Note saved: ${params.notes}`,
            includeInMemory: true
          };
        } catch (error) {
          return {
            isDone: false,
            error: `Failed to save note: ${error}`,
            includeInMemory: false
          };
        }
      }
    );
    
    // Register custom action for highlighting important elements
    this.registerAction(
      'highlight_important',
      'Highlight important elements on the page for later reference',
      {
        element_index: 'number',
        reason: 'string'
      },
      async (params: { element_index: number; reason: string }) => {
        console.log(`🎯 Highlighted element ${params.element_index}: ${params.reason}`);
        
        return {
          isDone: false,
          extractedContent: `Element ${params.element_index} highlighted: ${params.reason}`,
          includeInMemory: true
        };
      }
    );
  }
}

// Create custom controller with our registry
const customRegistry = new CustomRegistry();
const controller = new Controller(customRegistry);

// Browser configuration for advanced usage
const browserConfig: BrowserConfig = {
  headless: false, // Show browser for demonstration
  disableSecurity: false,
  newContextConfig: {
    viewport: { width: 1400, height: 900 },
    waitBetweenActions: 1500,
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
  }
};

const browser = new Browser(browserConfig);

// Complex research task
const task = `
Research the current state of AI browser automation tools by:

1. Visit GitHub and search for "browser automation AI" repositories
2. Find the top 3 most popular repositories (by stars)
3. For each repository:
   - Take notes on the main features and approach
   - Check the last update date and activity level
   - Highlight any unique or innovative features
   - Note the programming language and main dependencies

4. Then visit Reddit and search for discussions about AI browser automation
5. Take notes on common user experiences, challenges, and recommendations

Provide a comprehensive summary comparing these tools and highlighting key insights.
Use the custom note-taking and highlighting functions throughout your research.
`;

// Step counter for logging
let stepCounter = 0;

// Hook functions for monitoring
async function onStepStart(agent: Agent): Promise<void> {
  stepCounter++;
  console.log(`\n🚀 Starting step ${stepCounter}`);
  console.log(`Current task progress: ${stepCounter} steps completed`);
}

async function onStepEnd(agent: Agent): Promise<void> {
  console.log(`✅ Completed step ${stepCounter}`);
  
  // Save progress every 5 steps
  if (stepCounter % 5 === 0) {
    console.log(`💾 Saving progress at step ${stepCounter}...`);
    agent.saveHistory(`./research-progress-step-${stepCounter}.json`);
  }
}

// Custom step callback for monitoring
function stepCallback(state: any, output: any, step: number): void {
  console.log(`📊 Step ${step} summary:`);
  console.log(`- Actions taken: ${output.action?.length || 0}`);
  console.log(`- Current URL: ${state.url || 'Unknown'}`);
  
  // Log any notes taken
  if (output.action) {
    const noteActions = output.action.filter((a: any) => 
      typeof a === 'object' && 'take_notes' in a
    );
    if (noteActions.length > 0) {
      console.log(`📝 Notes taken in this step: ${noteActions.length}`);
    }
  }
}

// Done callback
async function doneCallback(history: any): Promise<void> {
  console.log('\n🎉 Research completed!');
  console.log(`Total steps: ${history.history.length}`);
  console.log(`Success: ${history.isSuccessful() ? 'Yes' : 'No'}`);
  
  // Compile all notes taken during research
  try {
    const notes = await fs.readFile('./browsing-notes.json', 'utf8')
      .then(data => JSON.parse(data))
      .catch(() => []);
    
    console.log(`\n📚 Research notes compiled: ${notes.length} total notes`);
    
    // Group notes by category
    const groupedNotes = notes.reduce((acc: any, note: any) => {
      const category = note.category || 'general';
      if (!acc[category]) acc[category] = [];
      acc[category].push(note);
      return acc;
    }, {});
    
    console.log('📋 Notes by category:');
    Object.entries(groupedNotes).forEach(([category, categoryNotes]: [string, any]) => {
      console.log(`  ${category}: ${categoryNotes.length} notes`);
    });
    
  } catch (error) {
    console.log('⚠️ Could not compile research notes:', error);
  }
}

// Custom output validator
async function validateOutput(result: string): Promise<boolean> {
  console.log('\n🔍 Validating research output...');
  
  // Check if result contains key information
  const hasGitHubInfo = result.toLowerCase().includes('github');
  const hasRedditInfo = result.toLowerCase().includes('reddit');
  const hasComparison = result.toLowerCase().includes('comparison') || 
                       result.toLowerCase().includes('compare');
  
  const isValid = hasGitHubInfo && hasRedditInfo && hasComparison;
  
  console.log(`- GitHub research: ${hasGitHubInfo ? '✅' : '❌'}`);
  console.log(`- Reddit research: ${hasRedditInfo ? '✅' : '❌'}`);
  console.log(`- Comparative analysis: ${hasComparison ? '✅' : '❌'}`);
  console.log(`Overall validation: ${isValid ? '✅ PASSED' : '❌ FAILED'}`);
  
  return isValid;
}

async function main() {
  try {
    console.log('🔬 Starting advanced AI browser automation research...');
    console.log('This example demonstrates advanced features and custom functions');
    
    // Clear any existing notes
    await fs.writeFile('./browsing-notes.json', '[]');
    
    // Create agent with advanced configuration
    const agent = new Agent(task, mainLlm, {
      browser,
      controller,
      pageExtractionLlm: extractionLlm,
      plannerLlm: plannerLlm,
      plannerInterval: 3, // Run planner every 3 steps
      useVision: true,
      enableMemory: true,
      maxFailures: 3,
      retryDelay: 10,
      validateOutput: true,
      maxActionsPerStep: 5,
      registerNewStepCallback: stepCallback,
      registerDoneCallback: doneCallback,
      includeAttributes: [
        'title', 'class', 'id', 'href', 'data-testid', 'aria-label',
        'placeholder', 'value', 'data-score', 'data-stars'
      ],
      saveConversationPath: './advanced-research-conversation.txt',
      generateGif: './research-session.gif', // Generate GIF of the session
    });
    
    console.log('🎯 Agent configured with:');
    console.log('- Main LLM: GPT-4o for complex reasoning');
    console.log('- Extraction LLM: GPT-4o-mini for data extraction');
    console.log('- Planner LLM: GPT-4o with creative temperature');
    console.log('- Custom actions: take_notes, highlight_important');
    console.log('- Memory: Enabled for context retention');
    console.log('- Output validation: Enabled');
    
    // Run the research with step hooks
    const history = await agent.run(50, onStepStart, onStepEnd);
    
    console.log('\n📊 Research Session Complete!');
    console.log(`Duration: ${history.totalDurationSeconds()} seconds`);
    console.log(`Token usage: ${history.totalInputTokens()} tokens`);
    
    if (history.isSuccessful()) {
      const finalResult = history.finalResult();
      if (finalResult) {
        console.log('\n📋 Research Summary:');
        console.log('=' .repeat(60));
        console.log(finalResult);
        
        // Validate the output
        const isValid = await validateOutput(finalResult);
        if (!isValid) {
          console.log('⚠️ Output validation failed - may need additional research');
        }
        
        // Save comprehensive results
        const results = {
          task,
          summary: finalResult,
          metadata: {
            steps: history.history.length,
            duration: history.totalDurationSeconds(),
            tokens: history.totalInputTokens(),
            successful: history.isSuccessful(),
            validated: isValid,
            timestamp: new Date().toISOString()
          }
        };
        
        await fs.writeFile('./research-results.json', JSON.stringify(results, null, 2));
        console.log('\n💾 Complete results saved to research-results.json');
      }
    } else {
      console.log('❌ Research was not completed successfully');
      const errors = history.errors();
      console.log(`Encountered ${errors.filter(e => e).length} errors`);
    }
    
  } catch (error) {
    console.error('❌ Error during advanced research:', error);
  } finally {
    console.log('\n🧹 Cleaning up...');
    // Cleanup will be handled automatically
  }
}

// Enhanced signal handling
process.on('SIGINT', () => {
  console.log('\n⏸️ Research interrupted...');
  console.log('All progress and notes have been saved.');
  console.log('You can resume from the last saved state.');
});

// Run the example
if (require.main === module) {
  main().catch(console.error);
}

export { main };