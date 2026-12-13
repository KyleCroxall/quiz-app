package com.christmasquiz.tv.core;

/** One connected browser (the TV screen or a phone). */
public abstract class Conn {
    boolean host;
    boolean admin; // a phone on the /admin page
    boolean lobbyless;
    String token;

    /** Queues a raw JSON frame for this connection. Never blocks the game. */
    public abstract void sendRaw(String json);

    public abstract void close();

    void emit(String event, Object data) {
        sendRaw(Js.o("t", "ev", "e", event, "d", data).toString());
    }

    /** Replies to a request that asked for an acknowledgement. */
    public interface Ack {
        void reply(Object payload);
    }
}
