package com.kelstar.ihne.config

import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import org.slf4j.LoggerFactory
import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.context.annotation.Primary
import org.springframework.jdbc.datasource.DelegatingDataSource
import org.springframework.stereotype.Component
import javax.sql.DataSource

@Component
@ConfigurationProperties(prefix = "spring.datasource")
class MyDataSourceProperties {
    var url: String? = null
    var username: String? = null
    var password: String? = null
    var driverClassName: String? = null
}

class RoutingDataSource(initialDataSource: DataSource) : DelegatingDataSource(initialDataSource) {
    private val log = LoggerFactory.getLogger(RoutingDataSource::class.java)

    fun updateTargetDataSource(newDataSource: DataSource) {
        val oldDataSource = targetDataSource
        targetDataSource = newDataSource
        log.info("Successfully updated target database datasource pool")
        if (oldDataSource is HikariDataSource) {
            try {
                log.info("Closing old HikariDataSource connection pool...")
                oldDataSource.close()
                log.info("Old HikariDataSource pool closed")
            } catch (e: Exception) {
                log.error("Error closing old HikariDataSource pool: ${e.message}", e)
            }
        }
    }
}

internal fun createHikariDataSource(
    jdbcUrl: String?,
    username: String?,
    password: String?,
    driverClassName: String?,
    connectionInitSql: String? = null,
): HikariDataSource {
    val config = HikariConfig().apply {
        this.jdbcUrl = jdbcUrl
        this.username = username
        this.password = password
        this.driverClassName = driverClassName
        this.isAllowPoolSuspension = true
        this.connectionTestQuery = "SELECT 1"
        this.connectionTimeout = 60_000
        this.validationTimeout = 1_000
        this.idleTimeout = 300_000
        this.minimumIdle = 2
        this.maximumPoolSize = 5
        this.maxLifetime = 600_000
        if (!connectionInitSql.isNullOrBlank()) {
            this.connectionInitSql = connectionInitSql
        }
    }
    return HikariDataSource(config)
}

@Configuration
class DataSourceConfig(private val properties: MyDataSourceProperties) {
    private val log = LoggerFactory.getLogger(DataSourceConfig::class.java)

    @Bean
    @Primary
    fun dataSource(): DataSource {
        log.info("Configuring dynamic RoutingDataSource with properties URL: ${properties.url}")
        return RoutingDataSource(
            createHikariDataSource(
                jdbcUrl = properties.url,
                username = properties.username,
                password = properties.password,
                driverClassName = properties.driverClassName,
            )
        )
    }
}
