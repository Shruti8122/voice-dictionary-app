// --- DOM Element Selection ---
        const searchForm = document.querySelector('.search-form');
        const input = document.getElementById('word-input');
        const dictionary = document.querySelector('.dictionary-app'); 
        const micBtn = document.getElementById('mic-btn'); 

        // --- Core API Function ---

        /**
         * Fetches dictionary data for a given word using an asynchronous API call.
         * It includes a 10-second timeout mechanism to prevent indefinitely hanging requests.
         * @param {string} word The word to look up.
         * @returns {Promise<Object>} The JSON response data containing dictionary entries.
         */
        async function dictionaryFn(word) {
            // AbortController is used to cancel the fetch request if it takes too long.
            const controller = new AbortController();
            // Set a 10-second (10000ms) timeout. If it expires, it will abort the fetch.
            const timeoutId = setTimeout(() => controller.abort(), 10000); 

            try {
                // Send the request, including the signal from the controller for timeout/abort handling.
                const res = await fetch(`https://freedictionaryapi.com/api/v1/entries/en/${word}`, { signal: controller.signal });
                // Clear the timeout if the request completes successfully before the 10 seconds.
                clearTimeout(timeoutId);

                // Check for HTTP errors (e.g., 404 Not Found, 500 Server Error).
                if (!res.ok) {
                    throw new Error(`Failed to fetch dictionary entry. Status: ${res.status}`);
                }

                // Parse the response body as JSON and return the data.
                const data = await res.json();
                return data;
            } catch (error) {
                // Ensure the timeout is cleared in case an error occurred before completion.
                clearTimeout(timeoutId);
                
                // Specifically handle the timeout error which is triggered by controller.abort().
                if (error.name === 'AbortError') {
                    throw new Error("Request timed out. Please try again.");
                }
                // Re-throw any other errors (network issues, JSON parsing errors, etc.)
                throw error;
            }
        }

        // --- Helper Functions for Rendering ---

        /** Renders simple status messages (like 'Welcome', 'Loading', or 'Error') 
         * by replacing the entire content of the dictionary display area.
         */
        function renderMessage(message, className = 'welcome-message') {
            dictionary.innerHTML = `<div class="${className} card">${message}</div>`;
        }

        /** Generates the HTML snippet specifically for the word's definition, 
         * related tags, and a primary content (Example or Synonyms).
         */
        function generateDefinitionHTML(topSense, synonyms) {
            const definition = topSense.definition || 'No definition text.';
            const tags = topSense.tags?.join(', ') || 'None';

            // Fallback Logic: Prioritize Example, then Synonyms, then default to N/A.
            let displayContent = topSense.examples?.[0]; 
            let displayLabel = `Example : `;
            
            if (!displayContent) {
                // If no example, check if synonyms are available to display.
                if (synonyms && synonyms !== 'None available') {
                    // Note: 'synonyms' here is the *truncated string* from processAndRenderData, 
                    // which is correct for display purposes.
                    displayContent = synonyms;
                    displayLabel = `Synonyms : `;
                } else {
                    // Final fallback if neither example nor synonyms are present.
                    displayContent = 'N/A';
                    displayLabel = `Example : `; // Default back to Example label for 'N/A'
                }
            } else {
                // If an example exists, wrap it in quotes for presentation.
                displayContent = `"${displayContent}"`;
            }

            // Return the HTML structure for the definition block.
            return `
                <div class="property">
                    <span>Definition : </span>
                    <span>${definition}</span>
                </div>
                
                <div class="property">
                    <span>Definition Tags : </span>
                    <em>${tags}</em>
                </div>
                
                <div class="property">
                    <span>${displayLabel}</span>
                    <em>${displayContent}</em>
                </div>
            `;
        }

        /**
         * Truncates a list of related words (synonyms/antonyms). 
         * If the total count exceeds a threshold (10), it lists only the first few (5) 
         * and appends a count of the remaining words.
         * @param {Array<string>} words The array of related words.
         * @param {number} threshold The length at which truncation occurs.
         * @param {number} displayLimit The number of words to display if truncation occurs.
         * @returns {string} The formatted string of words.
         */
        function processAndTruncateWords(words, threshold = 10, displayLimit = 5) {
            // Handle null, undefined, or empty array
            if (!words || words.length === 0) {
                return 'None available';
            }

            // Check if truncation is needed based on the user's specific request
            if (words.length > threshold) {
                const limitedWords = words.slice(0, displayLimit);
                const remainingCount = words.length - displayLimit;
                // Example: word1, word2, word3, word4, word5 (and 12 more)
                return `${limitedWords.join(', ')} (and ${remainingCount} more)`;
            }

            // If 10 or fewer, display all of them
            return words.join(', ');
        }


        /** Takes the raw data from the API, extracts the necessary fields, 
         * formats them, and updates the dictionary display area with the final HTML card.
         */
        function processAndRenderData(data, word) {
            // --- 1. Data Aggregation ---
            // Start with the first entry in the array, which usually holds the main info.
            const firstEntry = data.entries[0];
            
            // Get the phonetic transcription, or 'N/A' if not available.
            const phoneticText = firstEntry.pronunciations?.[0]?.text || 'N/A';
            
            // Consolidate ALL Parts of Speech found across all entries into a single comma-separated string.
            const allPartsOfSpeech = data.entries
                .map(entry => entry.partOfSpeech)
                .filter(pos => pos) // Filter out any undefined or null partsOfSpeech
                .join(', ');

            // Extract synonyms and antonyms (raw arrays) and process them for truncation.
            const rawSynonyms = firstEntry.synonyms || [];
            const rawAntonyms = firstEntry.antonyms || [];

            const synonyms = processAndTruncateWords(rawSynonyms);
            const antonyms = processAndTruncateWords(rawAntonyms);
            
            // Find the single, most relevant definition (sense) object with actual content.
            // It flattens all senses from all entries and gets the first one with a definition.
            const topSense = data.entries
                .flatMap(entry => entry.senses || [])
                .filter(sense => sense.definition)
                [0]; // Get the very first valid definition found

            // --- 2. HTML Generation ---
            // Build the main card structure, inserting all the processed data.
            let mainHTML = `<div class="card">
                <div class="property word-header-group">
                    <span>Word : </span>
                    <strong>${word}</strong>
                </div>

                <div class="property">
                    <span>Phonetic : </span>
                    <span>${phoneticText}</span>
                </div>
                
                <div class="section-divider"></div>
                
                <div class="property">
                    <span>Source : </span>
                    <a href="${data.source.url}" target="_blank">${data.source.url}</a>
                </div>

                <div class="property">
                    <span>Parts Of Speech : </span>
                    <strong>${allPartsOfSpeech || 'N/A'}</strong>
                </div>
                
                <div class="section-divider"></div>

                <div class="property">
                    <span>Synonyms : </span>
                    <span>${synonyms}</span>
                </div>
                
                <div class="property">
                    <span>Antonyms : </span>
                    <span>${antonyms}</span>
                </div>

                <div class="section-divider"></div>
                
                <!-- Conditionally include the detailed definition block, or a "not found" message. -->
                ${topSense 
                    ? generateDefinitionHTML(topSense, synonyms) 
                    : `<div class="property"><span>Definition : </span><span>No definitions found.</span></div>`
                }

            </div>`;

            // 3. Update the DOM
            dictionary.innerHTML = mainHTML;
        }


        // --- Main Controller Function ---

        /**
         * The main function to handle the entire dictionary lookup process: 
         * validation, loading, fetching, error handling, and rendering.
         */
        async function callDictionary() {
            // Get the word from the input field, remove whitespace, and prepare it for search.
            const word = input.value.trim(); 
            
            // Input validation: stop if the user hasn't typed anything.
            if (!word) {
                renderMessage(`Please enter a word.`, 'error-message');
                return;
            }
            
            // 1. Set Loading State: show a loading message and a spinner.
            renderMessage(`<p>Searching for "<strong>${word}</strong>"...</p><div class="loading-spinner"></div>`, 'welcome-message');
            
            let data;
            try {
                // 2. Fetch Data: Call the core API function.
                data = await dictionaryFn(word);
            } catch (error) {
                // 3. Handle Fetch Errors (e.g., 404, network, timeout).
                console.error("Dictionary fetch error:", error);
                // Display a user-friendly error message.
                renderMessage(`No definition found for "<strong>${word}</strong>". Try another word or check the spelling.`, 'error-message');
                return;
            }

            // Handle a successful fetch but a response with no actual dictionary entries.
            if (!data.entries || data.entries.length === 0) {
                renderMessage(`No entries found for "<strong>${word}</strong>".`, 'error-message');
                return;
            }

            // 4. Process and Render the successfully retrieved data.
            processAndRenderData(data, word);
        }


        // --- Event Listeners ---

        // 1. Listen for form submission (prevents default browser action, which is a page reload).
        searchForm.addEventListener('submit', function(event) {
            event.preventDefault(); // Stop the page from reloading
            callDictionary(); // Start the dictionary lookup
        });


        // --- Speech Recognition Logic ---
        // Get the browser-specific Speech Recognition API object (prefixed or standard).
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

        // Check if the current browser supports the Web Speech API.
        if (SpeechRecognition) {
            // Create a new recognition instance.
            const recognition = new SpeechRecognition();
            recognition.continuous = false; // Only listen for a single utterance.
            recognition.lang = 'en-US'; // Set language for transcription.

            // Handle click on the microphone button.
            micBtn.addEventListener('click', () => {
                micBtn.classList.add('mic-active'); // Add a class for visual feedback (e.g., a glow).
                renderMessage(`Say the word you want to look up...`, 'welcome-message');
                
                try {
                    // Start listening. This will prompt the user for microphone access if needed.
                    recognition.start();
                } catch (e) {
                    console.error("Speech recognition error:", e);
                }
            });

            // Handle the 'result' event when speech is successfully transcribed.
            recognition.addEventListener('result', (event) => {
                // Get the final, most confident transcription result.
                const transcript = event.results[0][0].transcript;
                
                micBtn.classList.remove('mic-active'); // Reset the button's visual state.
                
                // Populate the input field, clean it up (trim, lowercase), and start the search.
                input.value = transcript.trim().toLowerCase(); 
                callDictionary();
            });

            // Handle the 'end' event (fires when speech recognition stops).
            recognition.addEventListener('end', () => {
                micBtn.classList.remove('mic-active');
            });

            // Handle errors during speech recognition.
            recognition.addEventListener('error', (event) => {
                micBtn.classList.remove('mic-active');
                let errorMessage = `Speech recognition error: ${event.error}`;

                // Provide more helpful messages for common errors.
                if (event.error === 'not-allowed') {
                    errorMessage = `Microphone access denied. Please check your browser permissions.`;
                } else if (event.error === 'no-speech') {
                    errorMessage = `No speech detected. Click the microphone to try again.`;
                }
                renderMessage(errorMessage, 'error-message');
            });

        } else {
            // If the API isn't supported, hide the mic button to avoid confusion.
            micBtn.style.display = 'none';
            console.warn("Web Speech API is not supported in this browser. Microphone feature disabled.");
        }