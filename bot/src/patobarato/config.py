from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    telegram_api_id: int
    telegram_api_hash: str = Field(min_length=1)
    telegram_session_path: str = "data/reader.session"
    telegram_bot_token: str = Field(min_length=1)
    target_channel: str = Field(default="@patobarato", min_length=1)
    supabase_url: str = Field(min_length=1)
    supabase_service_key: str = Field(min_length=1)
    affiliate_tag: str = Field(default="patobarato-21", min_length=1)
    default_country: str = "ES"
    republish_after_days: int = 7
    stale_after_minutes: int = 30
    sources_refresh_seconds: int = 300
    http_timeout_seconds: float = 10.0
    guide_price_delay_seconds: float = 1.5
    check_deals_limit: int = 600
    aliexpress_app_key: str | None = None
    aliexpress_app_secret: str | None = None
    aliexpress_tracking_id: str | None = None
    awin_publisher_id: str | None = None
    awin_api_token: str | None = None
    awin_datafeed_key: str | None = None
    admin_url: str | None = None
    web_revalidate_url: str | None = None
    revalidate_secret: str | None = None
    admin_jobs_poll_seconds: float = 3.0
    # Idle polling of admin_jobs (no job in the last 5 minutes): fewer API requests and Supabase log lines.
    admin_jobs_idle_poll_seconds: float = 15.0
    # Public web, for the guide links and covers announced in the channel.
    site_url: str = "https://www.patobarato.com"
    # While Amazon Associates reviews the web (the only registered site), Amazon posts link to the deal
    # page on the web instead of Amazon. Set AMAZON_LINKS_TO_WEB=false once the account is approved.
    amazon_links_to_web: bool = True
    # Amazon Creators API (Associates Central > Herramientas > Creators API): the only source of the Amazon
    # prices and photos the web shows. Without both credentials the runner amazon_api is not registered and
    # the web shows no Amazon price or photo. Version 3.2 = Europe.
    amazon_creators_credential_id: str | None = None
    amazon_creators_credential_secret: str | None = None
    amazon_creators_version: str = "3.2"
    # IndexNow (Bing, Yandex, Seznam, Naver, Yep): new deal pages and guides are sent as they go out. The key
    # is public by design and the web serves it at /<key>.txt (web/public). INDEXNOW_KEY= (empty) turns it off.
    indexnow_key: str | None = "1514af70cd289a3aed897b9429c9c7e4"
    # DeepSeek writes the product descriptions and categories of the web (runner product_enrich).
    # Without a key the runner is not registered.
    deepseek_api_key: str | None = None
    deepseek_model: str = "deepseek-flash"
    # One line under the title of each Telegram post saying what the product is for (needs DeepSeek).
    post_taglines: bool = True
    # @patobaratobot (price-drop alerts). Without a token the alerts bot does not start.
    alerts_bot_token: str | None = None
    # JSON in env: {"pccomponentes": 1234}. A null/missing mid still publishes plain links.
    awin_merchants: dict[str, int | None] = Field(
        default_factory=lambda: {"pccomponentes": None, "mediamarkt": None, "elcorteingles": None}
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
