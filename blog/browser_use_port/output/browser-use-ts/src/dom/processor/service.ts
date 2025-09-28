import { Page } from 'playwright';
import { ProcessedDOMElement, SelectorMap } from '../views';

/**
 * DOMProcessor handles DOM processing and element extraction
 * TypeScript port of the Python DOM service
 */
export class DOMProcessor {
  private page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Process the current page and extract interactive elements
   */
  async processPage(): Promise<{
    elements: ProcessedDOMElement[];
    selectorMap: SelectorMap;
  }> {
    try {
      const elements = await this.extractInteractiveElements();
      const selectorMap = this.createSelectorMap(elements);

      return {
        elements,
        selectorMap,
      };
    } catch (error) {
      console.error('Error processing page:', error);
      return {
        elements: [],
        selectorMap: {},
      };
    }
  }

  /**
   * Extract interactive elements from the current page
   */
  private async extractInteractiveElements(): Promise<ProcessedDOMElement[]> {
    return await this.page.evaluate(() => {
      const elements: ProcessedDOMElement[] = [];
      const interactiveSelectors = [
        'button',
        'input',
        'select',
        'textarea',
        'a[href]',
        '[onclick]',
        '[role="button"]',
        '[tabindex]',
      ];

      let elementIndex = 0;

      interactiveSelectors.forEach(selector => {
        const nodeList = document.querySelectorAll(selector);
        nodeList.forEach((element: Element) => {
          const rect = element.getBoundingClientRect();
          
          // Only include visible elements
          if (rect.width > 0 && rect.height > 0) {
            const attributes: { [key: string]: string } = {};
            for (let i = 0; i < element.attributes.length; i++) {
              const attr = element.attributes[i];
              attributes[attr.name] = attr.value;
            }

            const processedElement: ProcessedDOMElement = {
              index: elementIndex++,
              tagName: element.tagName.toLowerCase(),
              text: element.textContent?.trim() || '',
              attributes,
              boundingBox: {
                x: rect.x,
                y: rect.y,
                width: rect.width,
                height: rect.height,
              },
              isVisible: true,
              selector: selector,
              xpath: generateXPath(element),
            };

            elements.push(processedElement);
          }
        });
      });

      // Helper function to generate XPath
      function generateXPath(element: Element): string {
        if (element.id) {
          return `//*[@id="${element.id}"]`;
        }

        const parts: string[] = [];
        let current: Element | null = element;

        while (current && current.nodeType === Node.ELEMENT_NODE) {
          let index = 0;
          let sibling = current.previousElementSibling;
          
          while (sibling) {
            if (sibling.tagName === current.tagName) {
              index++;
            }
            sibling = sibling.previousElementSibling;
          }

          const tagName = current.tagName.toLowerCase();
          const part = index > 0 ? `${tagName}[${index + 1}]` : tagName;
          parts.unshift(part);

          current = current.parentElement;
        }

        return '/' + parts.join('/');
      }

      return elements;
    });
  }

  /**
   * Create a selector map for quick element lookup
   */
  private createSelectorMap(elements: ProcessedDOMElement[]): SelectorMap {
    const selectorMap: SelectorMap = {};
    
    elements.forEach(element => {
      selectorMap[element.index] = {
        selector: element.selector,
        xpath: element.xpath,
        element,
      };
    });

    return selectorMap;
  }

  /**
   * Get elements by text content
   */
  async getElementsByText(text: string, exact: boolean = false): Promise<ProcessedDOMElement[]> {
    const { elements } = await this.processPage();
    return elements.filter(el => {
      if (exact) {
        return el.text === text;
      }
      return el.text.toLowerCase().includes(text.toLowerCase());
    });
  }

  /**
   * Get element by index
   */
  async getElementById(index: number): Promise<ProcessedDOMElement | null> {
    const { elements } = await this.processPage();
    return elements.find(el => el.index === index) || null;
  }
}