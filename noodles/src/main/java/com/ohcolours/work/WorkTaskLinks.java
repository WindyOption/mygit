package com.ohcolours.work;

/** Login can return only to an internal, ID-only task link. Never accept an arbitrary redirect. */
public final class WorkTaskLinks {
    private WorkTaskLinks() {}
    public static String destination(String next){
        return next!=null&&next.matches("/\\?task=[1-9]\\d{0,14}")?next:"/";
    }
}
