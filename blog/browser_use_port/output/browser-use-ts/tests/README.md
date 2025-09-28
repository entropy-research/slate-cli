# Browser-Use TypeScript Tests

This directory contains the test suite for the browser-use TypeScript library, converted and adapted from the original Python test suite.

## Test Structure

The test suite is organized to mirror the source code structure and covers:

### Core Functionality Tests
- **`agent/core-functionality.test.ts`** - Core agent functionality, initialization, action execution, state management
- **`browser/browser.test.ts`** - Browser and context management, configuration, lifecycle
- **`utils/utils.test.ts`** - Utility functions, time wrappers, environment variables
- **`telemetry/telemetry.test.ts`** - Telemetry system, event creation, user tracking

### Test Framework

We use **Vitest** as the testing framework because:
- Excellent TypeScript support out of the box
- Fast execution with native ESM support
- Jest-compatible API for easy migration
- Built-in coverage reporting
- Modern tooling and great developer experience

## Running Tests

### Basic Test Commands

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Run tests with UI
npm run test:ui

# Run specific test file
npm test browser.test.ts

# Run tests matching pattern
npm test --grep "Agent Core"
```

### Test Scripts in package.json

```json
{
  "scripts": {
    "test": "vitest",
    "test:ui": "vitest --ui", 
    "test:coverage": "vitest --coverage",
    "test:watch": "vitest --watch"
  }
}
```

## Test Configuration

### Environment Setup

Tests use a separate environment configuration:

- **`.env.test`** - Test-specific environment variables
- **`setup.ts`** - Global test setup and custom matchers
- **`vitest.config.ts`** - Vitest configuration

### Custom Matchers

We've added custom matchers for browser-use specific assertions:

```typescript
// Check if object is a valid agent
expect(agent).toBeValidAgent();

// Check if agent history contains specific action
expect(history).toHaveAction('search_google');
```

### Mock Objects

Tests use comprehensive mocks to avoid external dependencies:

```typescript
// Mock LLM for predictable responses
class MockLLM {
  async ainvoke(messages: any[]) {
    return mockResponse;
  }
}

// Mock browser to avoid launching real browsers in tests
const mockBrowser = new MockBrowser();
```

## Test Categories

### 1. Unit Tests
Focus on individual components in isolation:
- Utility functions
- Data models and validation
- Configuration objects
- State management

### 2. Integration Tests  
Test component interactions:
- Agent initialization with browser
- Message manager with LLM
- Browser context creation
- Action execution flow

### 3. Mock Tests
Test core functionality with mocked dependencies:
- Agent actions with mock LLM
- Browser operations with mock Playwright
- Telemetry with mock PostHog

## Key Test Patterns

### Testing Async Operations

```typescript
it('should handle async operations', async () => {
  const result = await agent.run(maxSteps);
  expect(result).toBeDefined();
});
```

### Testing Error Handling

```typescript
it('should handle errors gracefully', async () => {
  const failingLlm = createFailingMockLlm();
  const agent = new Agent(task, failingLlm);
  
  const history = await agent.run(5);
  expect(history.errors().length).toBeGreaterThan(0);
});
```

### Testing State Changes

```typescript
it('should track state correctly', async () => {
  const initialSteps = agent.state.nSteps;
  await agent.run(2);
  expect(agent.state.nSteps).toBeGreaterThan(initialSteps);
});
```

### Testing Configuration

```typescript
it('should respect configuration options', () => {
  const agent = new Agent(task, llm, {
    useVision: false,
    maxFailures: 5,
  });
  
  expect(agent.settings.useVision).toBe(false);
  expect(agent.settings.maxFailures).toBe(5);
});
```

## Testing Best Practices

### 1. Isolation
- Each test is independent
- Use `beforeEach`/`afterEach` for setup/cleanup
- Mock external dependencies

### 2. Clarity
- Descriptive test names
- Clear arrange/act/assert structure
- Focused assertions

### 3. Coverage
- Test happy paths and error cases
- Cover edge cases and boundary conditions
- Aim for high coverage of critical paths

### 4. Performance
- Use mocks to avoid slow operations
- Keep tests fast and focused
- Use appropriate timeouts

## Debugging Tests

### Debug Failing Tests

```bash
# Run specific test with verbose output
npm test browser.test.ts -- --reporter=verbose

# Run with debug logging
BROWSER_USE_LOGGING_LEVEL=debug npm test

# Run single test
npm test -- --grep "should create agent"
```

### Test Debugging Tips

1. **Use `console.log`** for debugging test flow
2. **Check mock calls** with `expect(mockFn).toHaveBeenCalledWith(...)`
3. **Verify state** at different points in test execution
4. **Use test debugger** with `debugger;` statements

## Coverage Reporting

Coverage reports are generated in multiple formats:
- **Text** - Console output during test run
- **HTML** - Interactive browser report in `coverage/`
- **JSON** - Machine-readable format for CI/CD

### Coverage Goals

- **Statements**: > 80%
- **Branches**: > 75%
- **Functions**: > 80%
- **Lines**: > 80%

## CI/CD Integration

Tests are designed to run in CI environments:

```yaml
# Example GitHub Actions
- name: Run Tests
  run: |
    npm install
    npm run test:coverage
    
- name: Upload Coverage
  uses: codecov/codecov-action@v3
```

## Mock Dependencies

### External Services
- **OpenAI/LLM APIs** - Mocked for predictable responses
- **Playwright Browser** - Mocked to avoid browser overhead
- **PostHog Telemetry** - Mocked to avoid external calls
- **File System** - Mocked for user ID persistence tests

### Browser Operations
- Page navigation
- Element interaction
- Screenshot capture
- State management

## Contributing to Tests

When adding new features:

1. **Add corresponding tests** for new functionality
2. **Update existing tests** if interfaces change
3. **Maintain test coverage** at target levels
4. **Follow naming conventions** for test files and descriptions
5. **Add documentation** for complex test scenarios

### Test File Naming

- `*.test.ts` - Unit and integration tests
- `*.spec.ts` - Specification tests
- Follow source structure: `src/agent/service.ts` → `tests/agent/service.test.ts`

## Known Limitations

1. **No Real Browser Testing** - All browser operations are mocked
2. **Limited LLM Integration** - Real LLM calls would be expensive and unreliable
3. **Platform Dependencies** - Some tests may behave differently across platforms
4. **Async Timing** - Some timing-dependent tests use mocked timers

For questions about the test suite, see the main project documentation or open an issue.