// Entry point for the New Albany case page. Every case has one like it: it hands its story
// to the shared engine, so the engine, three.js and the shared scenes load once for all cases.
import { main } from '../../scroll/engine.js';
import * as story from './story.js';
main(story);
