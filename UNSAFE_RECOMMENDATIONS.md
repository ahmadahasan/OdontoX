# Unsafe Recommendations

## 1. Rewriting OdontoX into TypeScript/NestJS
**Risk Level:** High  
**Why Risky:** 
- Violates PROJECT_RULES: "Do not rewrite working systems"
- OdontoX backend is already a functional Express.js application with established patterns
- Would introduce significant risk of breaking existing functionality
- Provides no immediate functional benefit
- Would require retesting the entire backend system
**Safer Alternative:** Continue enhancing the existing Express.js codebase with minimal, incremental changes. Use adapters and extensions rather than rewrites.

## 2. Splitting the Python AI Gateway into Per-Capability Microservices
**Risk Level:** Medium  
**Why Risky:** 
- Violates PROJECT_RULES: "Avoid unnecessary microservices" and "Prefer adapters over refactors"
- Current single FastAPI service handles all four capabilities cleanly
- Would introduce operational complexity (service discovery, inter-service communication, distributed monitoring)
- No current scaling needs justify this architectural change
**Safer Alternative:** Keep the unified Python AI gateway service. If scaling becomes necessary, consider horizontal scaling of the entire service rather than functional decomposition.

## 3. Migrating the LangGraph Agent to TypeScript
**Risk Level:** Medium  
**Why Risky:** 
- Violates PROJECT_RULES: "Do not rewrite working systems"
- The LangGraph agent is functional and working correctly
- Python has richer ecosystem for LangChain/LangGraph tools
- Would introduce risk without addressing any current problems
**Safer Alternative:** Maintain the LangGraph agent in Python. Focus on improving its integration and reliability rather than rewriting it.

## 4. Replacing Sequelize with Prisma or Mongoose
**Risk Level:** High  
**Why Risky:** 
- Violates PROJECT_RULES: "Preserve APIs whenever possible" and "Minimal invasive changes only"
- Would require rewriting all data access layers across the OdontoX backend
- High risk of introducing bugs in established, working code
- No clear benefit justifying the massive refactor
**Safer Alternative:** Continue using Sequelize. Address specific limitations through targeted improvements rather than ORM replacement.

## 5. Adding Kafka/RabbitMQ for Booking Events
**Risk Level:** Medium  
**Why Risky:** 
- Violates PROJECT_RULES: "Avoid unnecessary complexity" and "Premature optimization"
- Current direct HTTP call approach is simpler and sufficient for current scale
- Introduces operational complexity (message broker setup, monitoring, failure handling)
- No current throughput or decoupling requirements justify this
**Safer Alternative:** Continue with direct HTTP calls for inter-service communication. Implement message queuing only when actual scaling needs arise.

## 6. Switching MySQL to PostgreSQL or Vice Versa
**Risk Level:** High  
**Why Risky:** 
- Violates PROJECT_RULES: Explicitly states "MySQL is the source of truth for booking/doctors/users"
- Would require migrating all existing patient, dentist, clinic, and appointment data
- High risk of data loss or corruption during migration
- No technical necessity for the change
**Safer Alternative:** Keep MySQL as the primary database as established in PROJECT_RULES. Use PostgreSQL only for its intended purpose (LangGraph memory/state).

## 7. Adding Redis for Caching Prematurely
**Risk Level:** Low-Medium  
**Why Risky:** 
- Violates PROJECT_RULES: "Avoid premature optimization"
- Current system works adequately without additional caching layers
- Introduces another service to manage, monitor, and potentially fail
- No current performance issues justify this complexity
**Safer Alternative:** Monitor performance first. Implement caching only when specific performance bottlenecks are identified and measured.

## 8. Rewriting the Doctor Agent from Scratch
**Risk Level:** High  
**Why Risky:** 
- Violates PROJECT_RULES: "Do not rewrite working systems" and "Prefer adapters over refactors"
- The doctor agent (LangGraph-based) is functional and implements the required scheduling logic
- Would discard working AI reasoning capabilities
- High cost with uncertain benefit
**Safer Alternative:** Improve the existing agent through incremental enhancements, better tool implementations, and improved prompts rather than replacement.

## 9. Consolidating All AI Logic into a Single Monolithic Service
**Risk Level:** Medium  
**Why Risky:** 
- While the current architecture is already somewhat unified, extreme consolidation would violate modularity principles
- Different AI capabilities (YOLO detection, RAG chat, scheduling, treatment planning) have different scaling and update requirements
- Over-consolidation could make independent updates difficult
**Safer Alternative:** Maintain the current modular approach within the Python AI gateway, keeping distinct endpoints for different capabilities while preserving operational simplicity.

## 10. Implementing Full Event Sourcing for Appointment Data
**Risk Level:** High  
**Why Risky:** 
- Violates PROJECT_RULES: "Avoid unnecessary complexity" and "Focus on architecture and integrations"
- Current appointment tracking in MySQL is sufficient for clinical needs
- Would require significant changes to data modeling and access patterns
- No current regulatory or audit requirements justify this complexity
**Safer Alternative:** Keep the current appointment tracking approach. Enhance with specific audit trails only if legally required.

## General Principle Violations
All of the above recommendations violate one or more core principles from PROJECT_RULES.md:
- Do not rewrite working systems
- Minimal invasive changes only  
- Preserve APIs whenever possible
- Prefer adapters over refactors
- Avoid unnecessary microservices
- Avoid architecture purity over practicality
- Prioritize stability over elegance

These recommendations represent unnecessary architectural gold-plating that would introduce significant risk without delivering proportional functional value at the current project stage.