# Contributing to Browser-Use TypeScript

Thank you for your interest in contributing to browser-use-ts! This document provides guidelines and information for contributors.

## Table of Contents

- [Getting Started](#getting-started)
- [Development Setup](#development-setup)
- [Code Style and Standards](#code-style-and-standards)
- [Testing Guidelines](#testing-guidelines)
- [Pull Request Process](#pull-request-process)
- [Issue Reporting](#issue-reporting)
- [Documentation](#documentation)
- [Community Guidelines](#community-guidelines)

## Getting Started

### Prerequisites

- Node.js 18.0 or higher
- npm or yarn package manager
- Git
- Basic TypeScript knowledge

### Development Setup

1. **Fork and Clone**
   ```bash
   git clone https://github.com/YOUR_USERNAME/browser-use-ts.git
   cd browser-use-ts
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Set Up Environment**
   ```bash
   cp .env.example .env
   # Add your API keys and configuration
   ```

4. **Run Tests**
   ```bash
   npm test
   ```

5. **Build the Project**
   ```bash
   npm run build
   ```

6. **Run Examples**
   ```bash
   npm run example:basic
   ```

## Code Style and Standards

### TypeScript Guidelines

- Use strict TypeScript settings
- Prefer interfaces over types for object shapes
- Use meaningful variable and function names
- Add JSDoc comments for public APIs
- Use proper error handling with try/catch

### Code Formatting

We use ESLint and Prettier for code formatting:

```bash
# Check linting
npm run lint

# Fix linting issues
npm run lint:fix

# Check types
npm run typecheck
```

### File Organization

```
src/
├── agent/           # Core agent functionality
│   ├── service.ts   # Main Agent class
│   ├── views.ts     # Types and interfaces
│   └── prompts.ts   # Prompt templates
├── browser/         # Browser management
├── controller/      # Action execution
├── dom/            # DOM processing
├── telemetry/      # Analytics
├── utils/          # Utility functions
└── index.ts        # Main exports
```

### Naming Conventions

- **Files**: kebab-case (`agent-service.ts`)
- **Classes**: PascalCase (`AgentService`)
- **Functions**: camelCase (`executeAction`)
- **Constants**: UPPER_SNAKE_CASE (`MAX_RETRIES`)
- **Interfaces**: PascalCase (`BrowserConfig`)

### Import Organization

```typescript
// External libraries
import { z } from 'zod';
import { ChatOpenAI } from '@langchain/openai';

// Internal imports (relative)
import { Browser } from '../browser/browser';
import { Controller } from '../controller/service';

// Types and interfaces
import type { AgentConfig, ActionResult } from './views';
```

## Testing Guidelines

### Test Structure

We use Vitest for testing. Tests should be comprehensive and cover:

- **Unit tests** for individual functions
- **Integration tests** for component interactions
- **Mock tests** for external dependencies

### Writing Tests

```typescript
describe('Agent', () => {
  let agent: Agent;
  let mockLlm: MockLLM;

  beforeEach(() => {
    mockLlm = new MockLLM();
    agent = new Agent('test task', mockLlm);
  });

  afterEach(async () => {
    await agent.close();
  });

  it('should initialize correctly', () => {
    expect(agent).toBeValidAgent();
    expect(agent.task).toBe('test task');
  });

  it('should handle errors gracefully', async () => {
    mockLlm.shouldFail = true;
    const history = await agent.run(1);
    expect(history.errors().length).toBeGreaterThan(0);
  });
});
```

### Test Coverage

Maintain high test coverage:
- Statements: > 80%
- Branches: > 75%
- Functions: > 80%
- Lines: > 80%

### Running Tests

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run specific test
npm test agent.test.ts

# Run in watch mode
npm run test:watch
```

## Pull Request Process

### Before Submitting

1. **Create a branch** from `main`
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. **Make your changes** following our guidelines

3. **Add tests** for new functionality

4. **Update documentation** if needed

5. **Run the full test suite**
   ```bash
   npm test
   npm run lint
   npm run typecheck
   ```

6. **Commit your changes**
   ```bash
   git commit -m "feat: add new agent action for file upload"
   ```

### Commit Message Format

Use conventional commits:

```
type(scope): description

[optional body]

[optional footer]
```

Types:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes
- `refactor`: Code refactoring
- `test`: Test changes
- `chore`: Build/tooling changes

Examples:
```
feat(agent): add support for file upload actions
fix(browser): resolve memory leak in context creation
docs(readme): update installation instructions
```

### Pull Request Template

When creating a PR, include:

1. **Description** of changes
2. **Related issues** (if any)
3. **Type of change** (bug fix, feature, etc.)
4. **Testing performed**
5. **Screenshots** (for UI changes)

### Review Process

1. **Automated checks** must pass
2. **Code review** by maintainers
3. **Testing** in different environments
4. **Documentation** review if applicable

## Issue Reporting

### Bug Reports

Include the following information:

```markdown
**Describe the bug**
A clear description of what the bug is.

**To Reproduce**
Steps to reproduce the behavior:
1. Go to '...'
2. Click on '....'
3. See error

**Expected behavior**
What you expected to happen.

**Environment:**
- OS: [e.g. macOS, Windows, Linux]
- Node.js version: [e.g. 18.17.0]
- Library version: [e.g. 1.0.0]

**Additional context**
Add any other context about the problem here.
```

### Feature Requests

Use this template:

```markdown
**Feature Description**
A clear description of what you want to happen.

**Use Case**
Explain the use case and why this feature would be valuable.

**Proposed Solution**
Describe your proposed solution (if you have one).

**Alternatives Considered**
Any alternative solutions you've considered.
```

## Documentation

### Code Documentation

- Add JSDoc comments to all public APIs
- Include usage examples in comments
- Document complex algorithms and business logic
- Keep README.md up to date

### Example Documentation

```typescript
/**
 * Creates a new browser automation agent.
 * 
 * @example
 * ```typescript
 * const agent = new Agent(
 *   'Search for products on Amazon',
 *   new ChatOpenAI({ modelName: 'gpt-4o' })
 * );
 * 
 * const history = await agent.run();
 * ```
 * 
 * @param task - Description of what the agent should do
 * @param llm - Language model for decision making
 * @param options - Optional configuration settings
 */
constructor(
  task: string,
  llm: BaseChatModel,
  options?: AgentConstructorOptions
) {
  // Implementation
}
```

### Documentation Updates

When making changes that affect the public API:

1. Update relevant JSDoc comments
2. Update README.md if needed
3. Add examples for new features
4. Update migration guides for breaking changes

## Community Guidelines

### Code of Conduct

- Be respectful and inclusive
- Welcome newcomers and help them learn
- Focus on constructive feedback
- Respect different opinions and approaches

### Communication

- Use clear, concise language
- Provide context for your suggestions
- Be patient with response times
- Ask questions if something is unclear

### Getting Help

- Check existing issues and documentation first
- Provide complete information when asking questions
- Use appropriate channels (GitHub issues, discussions)
- Be specific about your problem or question

## Advanced Contributing

### Adding New Actions

To add a new browser action:

1. **Define the action interface**
   ```typescript
   interface UploadFileParams {
     filePath: string;
     elementIndex: number;
   }
   ```

2. **Implement the action**
   ```typescript
   async function uploadFile(
     params: UploadFileParams,
     browserContext: BrowserContext
   ): Promise<ActionResult> {
     // Implementation
   }
   ```

3. **Register the action**
   ```typescript
   registry.registerAction(
     'upload_file',
     'Upload a file to a file input element',
     UploadFileParamsSchema,
     uploadFile
   );
   ```

4. **Add tests**
   ```typescript
   it('should upload file correctly', async () => {
     // Test implementation
   });
   ```

5. **Update documentation**

### Extending Browser Capabilities

For browser-related contributions:

1. Follow Playwright best practices
2. Handle browser lifecycle properly
3. Add appropriate error handling
4. Consider cross-platform compatibility
5. Test with different browser engines

### Performance Considerations

- Profile code for performance bottlenecks
- Optimize memory usage
- Consider async/await patterns
- Minimize external dependencies
- Use efficient data structures

## Release Process

### Version Numbering

We follow semantic versioning (semver):
- `MAJOR.MINOR.PATCH`
- Breaking changes increment MAJOR
- New features increment MINOR
- Bug fixes increment PATCH

### Release Checklist

1. Update version in `package.json`
2. Update CHANGELOG.md
3. Run full test suite
4. Build and test package
5. Tag release in Git
6. Publish to npm
7. Update documentation

## Questions?

If you have questions about contributing:

1. Check existing documentation
2. Search through past issues
3. Ask in GitHub Discussions
4. Contact maintainers

Thank you for contributing to browser-use-ts! 🎉