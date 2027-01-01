import { getProxyLocale } from "@zoonk/learner-web/i18n/locale";
import { createRequestConfig } from "@zoonk/learner-web/i18n/request-config";
import { getRequestConfig } from "next-intl/server";
import { getAllMessages } from "./messages";

export default getRequestConfig(createRequestConfig(getAllMessages, getProxyLocale));
