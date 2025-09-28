#!/usr/bin/env node

// Simple test to check what's working in the TypeScript browser-use library
const { 
  Agent, 
  Browser, 
  Controller,
  DOMProcessor
} = require('./dist/index.js');

async function testBasicImports() {
  console.log('Testing basic imports...');
  
  // Test Browser instantiation
  try {
    console.log('1. Testing Browser...');
    const browser = new Browser({
      headless: true,
      disableSecurity: true
    });
    console.log('✓ Browser created successfully');
    
    // Test browser context creation
    const context = await browser.newContext();
    console.log('✓ Browser context created successfully');
    
    await browser.close();
    console.log('✓ Browser closed successfully');
  } catch (error) {
    console.log('✗ Browser test failed:', error.message);
  }
  
  // Test Controller instantiation
  try {
    console.log('\n2. Testing Controller...');
    const controller = new Controller();
    console.log('✓ Controller created successfully');
    
    const actions = controller.getAvailableActions();
    console.log('✓ Got available actions:', actions);
  } catch (error) {
    console.log('✗ Controller test failed:', error.message);
  }
  
  // Test Agent instantiation
  try {
    console.log('\n3. Testing Agent...');
    const agent = new Agent(
      'Test task', // task parameter
      null,        // llm parameter (null for testing)
      {}           // options parameter
    );
    console.log('✓ Agent created successfully');
  } catch (error) {
    console.log('✗ Agent test failed:', error.message);
  }
}

async function main() {
  console.log('=== Testing TypeScript browser-use library (compiled) ===\n');
  
  try {
    await testBasicImports();
    console.log('\n=== Test completed ===');
  } catch (error) {
    console.error('Test failed with error:', error);
  }
}

// Run the test
main().catch(console.error);