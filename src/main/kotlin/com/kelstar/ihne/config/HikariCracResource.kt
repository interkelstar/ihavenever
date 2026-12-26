package com.kelstar.ihne.config

import com.zaxxer.hikari.HikariDataSource
import org.crac.Context
import org.crac.Core
import org.crac.Resource
import org.flywaydb.core.Flyway
import org.slf4j.LoggerFactory
import org.springframework.context.annotation.Lazy
import org.springframework.stereotype.Component
import java.io.File
import javax.sql.DataSource

@Component
@Lazy(false)
class HikariCracResource(private val dataSource: DataSource) : Resource {
    private val logger = LoggerFactory.getLogger(javaClass)

    init {
        Core.getGlobalContext().register(this)
        logger.info("Registered HikariCracResource with CRaC Global Context")
    }

    override fun beforeCheckpoint(context: Context<out Resource>?) {
        logger.info("CRaC beforeCheckpoint: preparing to close Hikari connection pool")
        val targetDs = (dataSource as? RoutingDataSource)?.targetDataSource
        if (targetDs is HikariDataSource) {
            try {
                targetDs.close()
                logger.info("Hikari connection pool closed successfully before checkpoint")
            } catch (e: Exception) {
                logger.error("Error closing Hikari connection pool: ${e.message}", e)
            }
        } else {
            logger.warn("Underlying datasource was not a HikariDataSource, skipping close")
        }
    }

    override fun afterRestore(context: Context<out Resource>?) {
        logger.info("CRaC afterRestore: loading dynamic configuration and reconstructing datasource pool")

        val envOverrides = readEnvFile(File("/tmp/env.properties"))

        fun resolveEnv(key: String): String? =
            envOverrides[key]?.takeIf { it.isNotBlank() } ?: System.getenv(key)?.takeIf { it.isNotBlank() }

        // Promote runtime Cloud Run env vars into system properties so beans created before
        // the checkpoint see the current revision's values (System.getenv() stays frozen at
        // checkpoint time on CRaC restore).
        RUNTIME_ENV_TO_PROP.forEach { (envKey, propKey) ->
            envOverrides[envKey]?.takeIf { it.isNotBlank() }?.let { System.setProperty(propKey, it) }
        }

        val dbProfile = resolveEnv("DB_PROFILE") ?: "postgres"
        val dbUrl = resolveEnv("DB_URL") ?: "localhost"
        val dbPort = resolveEnv("DB_PORT") ?: if (dbProfile == "mysql") "3306" else "5432"
        val dbName = resolveEnv("DB_NAME") ?: "ihne"
        val dbUser = resolveEnv("DB_USER") ?: "root"
        val dbPass = resolveEnv("DB_PASS") ?: "pw"
        val dbParams = resolveEnv("DB_PARAMS") ?: ""
        val dbInitSql = resolveEnv("DB_INIT_SQL") ?: ""

        val driverClassName = if (dbProfile == "mysql") "com.mysql.cj.jdbc.Driver" else "org.postgresql.Driver"
        val jdbcUrl = if (dbProfile == "mysql") {
            val q = if (dbParams.startsWith("?") || dbParams.isEmpty()) dbParams else "?$dbParams"
            "jdbc:mysql://$dbUrl:$dbPort/$dbName${q.ifEmpty { "?useUnicode=yes&characterEncoding=UTF-8" }}"
        } else {
            "jdbc:postgresql://$dbUrl:$dbPort/$dbName$dbParams"
        }

        val finalUrl = resolveEnv("SPRING_DATASOURCE_URL") ?: jdbcUrl
        val finalUser = resolveEnv("SPRING_DATASOURCE_USERNAME") ?: dbUser
        val finalPass = resolveEnv("SPRING_DATASOURCE_PASSWORD") ?: dbPass
        val finalDriver = resolveEnv("SPRING_DATASOURCE_DRIVER_CLASS_NAME") ?: driverClassName

        logger.info("Recreating Hikari pool with URL: {}", finalUrl)
        val newDs = createHikariDataSource(
            jdbcUrl = finalUrl,
            username = finalUser,
            password = finalPass,
            driverClassName = finalDriver,
            connectionInitSql = dbInitSql,
        )

        if (dbProfile == "postgres") {
            logger.info("CRaC afterRestore: running Flyway migration against restored datasource")
            Flyway.configure()
                .dataSource(newDs)
                .baselineOnMigrate(true)
                .baselineVersion("0")
                .load()
                .migrate()
            logger.info("CRaC afterRestore: Flyway migration completed successfully")
        }

        if (dataSource is RoutingDataSource) {
            dataSource.updateTargetDataSource(newDs)
            logger.info("RoutingDataSource delegate successfully updated with new connection pool")
        } else {
            throw IllegalStateException(
                "Primary DataSource is not an instance of RoutingDataSource. Cannot update target!"
            )
        }
    }

    private fun readEnvFile(file: File): Map<String, String> {
        if (!file.exists()) return emptyMap()
        return try {
            file.readLines().mapNotNull { line ->
                val idx = line.indexOf('=')
                if (idx > 0) line.substring(0, idx) to line.substring(idx + 1) else null
            }.toMap().also {
                logger.info("Loaded {} runtime env overrides from {}", it.size, file.path)
            }
        } catch (e: Exception) {
            logger.warn("Could not load {}: {}", file.path, e.message, e)
            emptyMap()
        }
    }

    companion object {
        private val RUNTIME_ENV_TO_PROP = mapOf(
            "GEMINI_ENABLED" to "gemini.enabled",
            "AI_FREE_MODE" to "ai.free-mode",
            "AI_MAX_GENERATIONS_PER_ROOM" to "ai.max-generations-per-room",
            "BMC_WEBHOOK_SECRET" to "bmc.webhook.secret",
            "ADMIN_PASSWORD" to "admin.password",
        )
    }
}
